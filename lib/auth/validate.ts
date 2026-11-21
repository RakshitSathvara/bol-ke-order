/** What a login id and a password must look like. Pure, so it is unit-tested. */

/** Lower-case letters, digits, dot, dash and underscore; 3 to 32 characters. */
export function checkLoginId(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const loginId = input.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9._-]{2,31}$/.test(loginId) ? loginId : null;
}

export const MIN_PASSWORD_LENGTH = 8;

/** 8 to 128 characters. Length is what matters; no forced symbols. */
export function checkPassword(input: unknown): string | null {
  if (typeof input !== "string") return null;
  return input.length >= MIN_PASSWORD_LENGTH && input.length <= 128 ? input : null;
}
