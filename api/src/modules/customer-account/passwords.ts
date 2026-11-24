import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { ORPCError } from '@orpc/server';

const options = { N: 32_768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const keyLength = 64;
let pending = 0;

const derive = async (password: string, salt: Buffer) => {
  if (pending >= 4) throw new ORPCError('TOO_MANY_REQUESTS', { message: 'Try again shortly' });

  pending += 1;

  try {
    return await new Promise<Buffer>((resolve, reject) => {
      scrypt(password, salt, keyLength, options, (error, key) => {
        if (error) reject(error);
        else resolve(key);
      });
    });
  } finally {
    pending -= 1;
  }
};

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');

export const newSessionSecret = () => randomBytes(32).toString('base64url');

export const hashPassword = async (password: string) => {
  const salt = randomBytes(16);
  const key = await derive(password, salt);

  return `v1.${salt.toString('base64url')}.${key.toString('base64url')}`;
};

export const verifyPassword = async (password: string, passwordHash: string | undefined) => {
  const match = /^v1\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{86})$/.exec(passwordHash ?? '');
  const salt = match?.[1] ? Buffer.from(match[1], 'base64url') : Buffer.alloc(16);
  const expected = match?.[2] ? Buffer.from(match[2], 'base64url') : Buffer.alloc(keyLength);
  const key = await derive(password, salt);

  return timingSafeEqual(key, expected) && !!match;
};
