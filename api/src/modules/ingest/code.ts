import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { config } from '#/config.ts';

/**
 * The connection code (`docs/network.md`): `mto1_<base64url JSON {u, o, c}>.<secret>`. MTO keeps
 * the secret's SHA-256 only.
 */
const PREFIX = 'mto1_';

const Claims = z.object({ u: z.string(), o: z.string().min(1), c: z.string().min(1) });

const SECRET = /^[A-Za-z0-9_-]{43}$/;

const hashOf = (secret: string) => createHash('sha256').update(secret).digest('hex');

/** A new code for the member's link, shown once, and the hash to store. */
export const newCode = (orgId: string, linkId: string) => {
  const secret = randomBytes(32).toString('base64url');
  const claims = JSON.stringify({ u: `${config.publicUrl}/api`, o: orgId, c: linkId });

  return {
    code: `${PREFIX}${Buffer.from(claims).toString('base64url')}.${secret}`,
    hash: hashOf(secret),
  };
};

const parsedJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** The organisation, link and secret a code names, or null when it is not a code. */
export const readCode = (code: string | undefined) => {
  if (!code?.startsWith(PREFIX)) return null;

  const dot = code.lastIndexOf('.');
  const secret = code.slice(dot + 1);

  if (dot < PREFIX.length || !SECRET.test(secret)) return null;

  const claims = Claims.safeParse(
    parsedJson(Buffer.from(code.slice(PREFIX.length, dot), 'base64url').toString('utf8')),
  );

  return claims.success ? { orgId: claims.data.o, linkId: claims.data.c, secret } : null;
};

/** Whether `secret` is the one `hash` was made from, in constant time. */
export const secretMatches = (secret: string, hash: string | null) =>
  hash?.length === 64 &&
  timingSafeEqual(Buffer.from(hashOf(secret), 'hex'), Buffer.from(hash, 'hex'));
