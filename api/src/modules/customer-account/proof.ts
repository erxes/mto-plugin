import { verifyCustomerToken } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { z } from 'zod';
import { config, PLUGIN } from '#/config.ts';

const proofMaxAgeMs = 5 * 60_000;

const Profile = z.object({
  id: z.string(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
});

const Sessions = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      clientId: z.string(),
      current: z.boolean(),
      createdAt: z.iso.datetime(),
    }),
  ),
});

const Logins = z.object({
  data: z.array(z.object({ kind: z.enum(['email', 'phone']), value: z.string() })),
});

const invalidProof = () =>
  new ORPCError('UNAUTHORIZED', { message: 'Enter a new email verification code' });

const coreUnavailable = () =>
  new ORPCError('BAD_GATEWAY', { message: 'Customer verification is temporarily unavailable' });

const readCore = async (path: string, authorization: string, origin?: string) => {
  const response = await fetch(`${config.coreUrl.replace(/\/+$/, '')}/core/v1/customer/me${path}`, {
    headers: { Authorization: authorization, ...(origin && { Origin: origin }) },
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  }).catch(() => {
    throw coreUnavailable();
  });

  if (response.status === 401 || response.status === 403) throw invalidProof();

  if (!response.ok) throw coreUnavailable();

  const value: unknown = await response.json().catch(() => null);

  return value;
};

export const verifyEmailProof = async (
  authorization: string | undefined,
  orgId: string,
  email: string,
  origin?: string,
) => {
  if (!authorization) throw invalidProof();

  const verified = await verifyCustomerToken(authorization, { coreUrl: config.coreUrl }).catch(
    () => null,
  );

  if (verified?.clientId !== PLUGIN || verified.orgId !== orgId) throw invalidProof();

  const [rawProfile, rawSessions, rawLogins] = await Promise.all([
    readCore('', authorization, origin),
    readCore('/sessions', authorization, origin),
    readCore('/logins', authorization, origin),
  ]);

  const profile = Profile.safeParse(rawProfile);
  const sessions = Sessions.safeParse(rawSessions);
  const logins = Logins.safeParse(rawLogins);

  if (!profile.success || !sessions.success || !logins.success) throw coreUnavailable();

  const session = sessions.data.data.find((item) => item.current && item.clientId === PLUGIN);
  const now = Date.now();
  const createdAt = session ? Date.parse(session.createdAt) : 0;

  if (
    !session ||
    createdAt < now - proofMaxAgeMs ||
    createdAt > now + 30_000 ||
    profile.data.id !== verified.customerId ||
    !logins.data.data.some((login) => login.kind === 'email' && login.value === email)
  ) {
    throw invalidProof();
  }

  return {
    orgId,
    customerId: verified.customerId,
    sessionId: session.id,
    user: { ...profile.data, email },
  };
};
