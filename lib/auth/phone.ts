/**
 * Phone numbers as a sign-in id (Plan 04, step 2). Pure, so it is unit-tested.
 *
 * What was typed becomes one form, +91 and ten digits: spaces and dashes go,
 * and a leading 0, 91 or +91 is dropped first. Indian mobile numbers start
 * with 6, 7, 8 or 9; anything else is refused, because the code will later
 * come by SMS. lib/shop/validate.ts keeps its looser check for the phone
 * fields that are not a sign-in.
 */
export function normalizePhone(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const compact = input.replace(/[\s-]/g, "");
  const match = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(compact);
  return match ? `+91${match[1]}` : null;
}

/** "+919876543210" -> "+91 98765 43210", for showing a number back. */
export function formatPhone(phone: string): string {
  const match = /^\+91(\d{5})(\d{5})$/.exec(phone);
  return match ? `+91 ${match[1]} ${match[2]}` : phone;
}
