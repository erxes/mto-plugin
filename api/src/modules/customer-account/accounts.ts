import { ORPCError } from '@orpc/server';
import { and, eq, gt, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { core } from '#/core.ts';
import { type Tx, uniqueViolation, withOrg } from '#/db/client.ts';
import { digest, hashPassword, newSessionSecret, verifyPassword } from './passwords.ts';
import { verifyEmailProof } from './proof.ts';
import {
  mtoCustomerAccounts as accounts,
  mtoCustomerAccountSessions as sessions,
  mtoCustomerLoginAttempts as attempts,
} from './schema.ts';

const LOGIN_ATTEMPTS = 8;
const SESSION_SECONDS = 30 * 24 * 60 * 60;

const invalidCredentials = () =>
  new ORPCError('UNAUTHORIZED', { message: 'Wrong email or password' });

type AccountRef = { orgId: string; customerId: string };

type AccountLogin = { orgId: string; email: string; password: string };

const sessionFrom = (authorization: string | undefined) => {
  const match = /^Bearer ([A-Za-z0-9_-]{1,64})\.([A-Za-z0-9_-]{43})$/i.exec(authorization ?? '');

  if (!match?.[1] || !match[2]) return null;

  return { orgId: match[1], tokenHash: digest(match[2]) };
};

const newSession = async (tx: Tx, ref: AccountRef, proofSessionId?: string) => {
  const secret = newSessionSecret();

  await tx
    .delete(sessions)
    .where(and(eq(sessions.customerId, ref.customerId), lte(sessions.expiresAt, sql`now()`)));
  await tx.insert(sessions).values({
    ...ref,
    tokenHash: digest(secret),
    expiresAt: sql`now() + make_interval(secs => ${SESSION_SECONDS})`,
    proofSessionId,
  });

  return { token: `${ref.orgId}.${secret}`, expiresIn: SESSION_SECONDS };
};

const eligible = (tokenHash: string) =>
  and(
    eq(sessions.tokenHash, tokenHash),
    gt(sessions.expiresAt, sql`now()`),
    isNull(sessions.revokedAt),
  );

const readSession = (authorization: string | undefined) => {
  const token = sessionFrom(authorization);

  if (!token) return Promise.resolve(null);

  return withOrg(token.orgId, async (tx) => {
    const [session] = await tx
      .select({ orgId: accounts.orgId, customerId: accounts.customerId, email: accounts.email })
      .from(sessions)
      .innerJoin(accounts, eq(accounts.customerId, sessions.customerId))
      .where(eligible(token.tokenHash))
      .limit(1);

    return session ?? null;
  });
};

export const verifyMtoAccountSession = async (
  authorization: string | undefined,
): Promise<AccountRef | null> => {
  const session = await readSession(authorization);

  return session ? { orgId: session.orgId, customerId: session.customerId } : null;
};

const userOf = async ({ orgId, customerId, email }: AccountRef & { email: string }) => {
  const customer = await core
    .forOrg(orgId)
    .customers.get({ id: customerId })
    .catch(() => {
      throw new ORPCError('BAD_GATEWAY', {
        message: 'Customer profile is temporarily unavailable',
      });
    });

  return { id: customerId, email, firstName: customer.firstName, lastName: customer.lastName };
};

export const accountMe = async (authorization: string | undefined) => {
  const session = await readSession(authorization);

  if (!session) throw new ORPCError('UNAUTHORIZED', { message: 'Sign in to continue' });

  return { user: await userOf(session) };
};

export const endAccountSession = async (authorization: string | undefined) => {
  const token = sessionFrom(authorization);

  if (token) {
    await withOrg(token.orgId, (tx) =>
      tx
        .update(sessions)
        .set({ revokedAt: sql`now()` })
        .where(eligible(token.tokenHash)),
    );
  }

  return { ok: true };
};

const allowAttempt = (orgId: string, emailHash: string) =>
  withOrg(orgId, async (tx) => {
    const freshWindow = sql`now() + interval '15 minutes'`;
    const expired = lte(attempts.expiresAt, sql`now()`);
    await tx.delete(attempts).where(expired);

    const [attempt] = await tx
      .insert(attempts)
      .values({ orgId, emailHash, attempts: 1, expiresAt: freshWindow })
      .onConflictDoUpdate({
        target: [attempts.orgId, attempts.emailHash],
        set: {
          attempts: sql`case when ${expired} then 1 else ${attempts.attempts} + 1 end`,
          expiresAt: sql`case when ${expired} then ${freshWindow} else ${attempts.expiresAt} end`,
        },
        setWhere: or(expired, lt(attempts.attempts, LOGIN_ATTEMPTS)),
      })
      .returning({ emailHash: attempts.emailHash });

    return Boolean(attempt);
  });

export const loginAccount = async ({ orgId, email, password }: AccountLogin) => {
  const emailHash = digest(email);

  if (!(await allowAttempt(orgId, emailHash))) {
    throw new ORPCError('TOO_MANY_REQUESTS', {
      message: 'Too many sign-in attempts. Try again in 15 minutes',
    });
  }

  const [account] = await withOrg(orgId, (tx) =>
    tx
      .select({ customerId: accounts.customerId, passwordHash: accounts.passwordHash })
      .from(accounts)
      .where(eq(accounts.email, email))
      .limit(1),
  );

  const matches = await verifyPassword(password, account?.passwordHash);

  if (!account || !matches) throw invalidCredentials();

  const ref = { orgId, customerId: account.customerId };
  const user = await userOf({ ...ref, email });

  const token = await withOrg(orgId, async (tx) => {
    const [current] = await tx
      .select({ customerId: accounts.customerId })
      .from(accounts)
      .where(
        and(
          eq(accounts.customerId, ref.customerId),
          eq(accounts.passwordHash, account.passwordHash),
        ),
      )
      .for('update')
      .limit(1);

    if (!current) throw invalidCredentials();

    await tx.delete(attempts).where(eq(attempts.emailHash, emailHash));

    return newSession(tx, ref);
  });

  return { ...token, user };
};

export const setAccountPassword = async (
  { orgId, email, password }: AccountLogin,
  authorization: string | undefined,
  origin: string | undefined,
  mode: 'signup' | 'reset',
) => {
  const { customerId, sessionId, user } = await verifyEmailProof(
    authorization,
    orgId,
    email,
    origin,
  );

  const ref = { orgId, customerId };
  const passwordHash = await hashPassword(password);

  const token = await withOrg(orgId, async (tx) => {
    if (mode === 'signup') {
      const [added] = await tx
        .insert(accounts)
        .values({ ...ref, email, passwordHash })
        .onConflictDoNothing()
        .returning({ customerId: accounts.customerId });

      if (!added)
        throw new ORPCError('CONFLICT', {
          message: 'This account already exists. Sign in or reset the password',
        });
    } else {
      const [updated] = await tx
        .update(accounts)
        .set({ passwordHash })
        .where(and(eq(accounts.customerId, customerId), eq(accounts.email, email)))
        .returning({ customerId: accounts.customerId });

      if (!updated)
        throw new ORPCError('NOT_FOUND', { message: 'No account exists for this verified email' });

      await tx
        .update(sessions)
        .set({ revokedAt: sql`now()` })
        .where(and(eq(sessions.customerId, customerId), isNull(sessions.revokedAt)));
      await tx.delete(attempts).where(eq(attempts.emailHash, digest(email)));
    }

    return newSession(tx, ref, sessionId);
  }).catch((error: unknown) => {
    if (uniqueViolation(error) === 'mto_customer_account_sessions_proof_key') {
      throw new ORPCError('UNAUTHORIZED', { message: 'Enter a new email verification code' });
    }

    throw error;
  });

  return { ...token, user };
};
