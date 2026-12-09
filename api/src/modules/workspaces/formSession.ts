import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { config } from '#/config.ts';

/**
 * A form session (`docs/network.md`, "Registration form"): `mtos1.<base64url JSON {o, c, e}>.<HMAC>`.
 * It lets the website act as the registration's applicant for its form only, until `e`.
 */
const PREFIX = 'mtos1.';

export const FORM_SESSION_SECONDS = 2 * 60 * 60;

const Claims = z.object({
  o: z.string().min(1),
  c: z.string().min(1),
  r: z.string().min(1).optional(),
  e: z.number().int(),
});

const key = createHash('sha256').update(`mto-form-session:${config.pluginSecret}`).digest();

const signatureOf = (claims: string) => createHmac('sha256', key).update(claims).digest();

export const newFormSession = (orgId: string, customerId: string, registrationId?: string) => {
  const claims = Buffer.from(
    JSON.stringify({
      o: orgId,
      c: customerId,
      r: registrationId,
      e: Math.floor(Date.now() / 1000) + FORM_SESSION_SECONDS,
    }),
  ).toString('base64url');

  return `${PREFIX}${claims}.${signatureOf(claims).toString('base64url')}`;
};

const parsedJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** The organisation and applicant a live session names, or null. */
export const readFormSession = (token: string | undefined) => {
  if (!token?.startsWith(PREFIX) || token.length > 2000) return null;

  const [claims, signature] = token.slice(PREFIX.length).split('.');

  if (!claims || !signature) return null;

  const given = Buffer.from(signature, 'base64url');
  const expected = signatureOf(claims);

  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  const parsed = Claims.safeParse(parsedJson(Buffer.from(claims, 'base64url').toString('utf8')));

  if (!parsed.success || parsed.data.e * 1000 <= Date.now()) return null;

  return { orgId: parsed.data.o, customerId: parsed.data.c, registrationId: parsed.data.r };
};
