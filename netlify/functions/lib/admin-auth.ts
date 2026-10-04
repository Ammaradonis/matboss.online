import { createHash, timingSafeEqual } from 'crypto';

/** True when the request carries the Netlify `PASSWORD` that guards /admin. */
export function isAdminPassword(password: unknown): boolean {
  const expected = process.env.PASSWORD?.trim();
  if (!expected || typeof password !== 'string') return false;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(password), digest(expected));
}
