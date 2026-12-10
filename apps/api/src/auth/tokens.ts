import { createHash, randomBytes } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

/** 32 random bytes, base64url (43 characters). Sent to the user, never stored. */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

/** What the database stores for a token. A database leak gives no usable tokens. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** argon2id with the library defaults (OWASP minimums: 19 MiB, t=2, p=1). */
export function hashPassword(password: string): Promise<string> {
  return hash(password);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | undefined;

/**
 * Runs a password check against a throwaway hash, so a login for an unknown
 * email takes as long as one for a real account.
 */
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= hashPassword(newToken());
  await verifyPassword(await dummyHash, password);
}

export const SESSION_COOKIE = 'ta_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
/** A blocked sign-in sends a new verification link at most this often. */
export const VERIFICATION_RESEND_COOLDOWN_MS = 60 * 1000;
/** Sessions update last_seen_at at most this often, not on every request. */
export const SESSION_TOUCH_INTERVAL_MS = 60 * 60 * 1000;
