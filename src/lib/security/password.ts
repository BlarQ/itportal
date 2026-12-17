import crypto from 'node:crypto';

const KEY_LENGTH = 64;
const COST = 16384;

/** Hashes a password with scrypt: scrypt$N$saltB64$hashB64 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, KEY_LENGTH, { N: COST });
  return `scrypt$${COST}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function isHashedPassword(value: string | undefined | null): boolean {
  return typeof value === 'string' && value.startsWith('scrypt$');
}

export function verifyPassword(password: string, stored: string | undefined | null): boolean {
  if (!isHashedPassword(stored)) return false;
  const [, costStr, saltB64, hashB64] = (stored as string).split('$');
  const expected = Buffer.from(hashB64, 'base64');
  const actual = crypto.scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length, {
    N: Number(costStr) || COST,
  });
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

/** Used to equalise timing when the account does not exist. */
const DUMMY_HASH = hashPassword(crypto.randomBytes(12).toString('hex'));
export function burnPasswordCheck(password: string): void {
  verifyPassword(password, DUMMY_HASH);
}

