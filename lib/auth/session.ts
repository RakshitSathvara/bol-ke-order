/**
 * Signed session tokens. A token is `<payload>.<signature>`, both base64url:
 * the payload is JSON, the signature is HMAC-SHA256 over it with SESSION_SECRET.
 * Stateless, so the proxy can check one without a database call.
 *
 * Uses Web Crypto, which runs in the proxy as well as in route handlers.
 */

export type Role = "store" | "distributor";

export type Session = {
  accountId: string;
  role: Role;
  loginId: string;
  name: string;
  /** The shop a store account belongs to; null for a distributor. */
  shopId: string | null;
  distributorId: string;
  /** Expiry, in seconds since the epoch. */
  exp: number;
};

/**
 * Whether the session cookie is sent over HTTPS only. Always in production,
 * except where a local copy is served over plain http://, which browsers would
 * otherwise refuse the cookie for: the Docker setup sets SESSION_COOKIE_SECURE=false.
 */
export function secureCookies(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.SESSION_COOKIE_SECURE === "false") return false;
  return env.NODE_ENV === "production";
}

/** Each site keeps its own cookie, so one browser can be signed in to both. */
export const SESSION_COOKIE: Record<Role, string> = {
  store: "bko_store",
  distributor: "bko_distributor",
};

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function signSession(
  session: Omit<Session, "exp">,
  secret: string,
  now = Date.now(),
): Promise<string> {
  const payload = toBase64Url(
    encoder.encode(JSON.stringify({ ...session, exp: Math.floor(now / 1000) + SESSION_TTL_SECONDS })),
  );
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

/**
 * Returns the session if the token is genuine, unexpired and for this site.
 * Anything else, including a token for the other site, gives null.
 */
export async function verifySession(
  token: string | undefined,
  role: Role,
  secret: string,
  now = Date.now(),
): Promise<Session | null> {
  if (!token) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  try {
    const genuine = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(secret),
      fromBase64Url(signature),
      encoder.encode(payload),
    );
    if (!genuine) return null;
    const session = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as Session;
    if (session.role !== role) return null;
    if (typeof session.exp !== "number" || session.exp * 1000 <= now) return null;
    if (role === "store" && !session.shopId) return null;
    if (!session.accountId || !session.distributorId) return null;
    return session;
  } catch {
    return null;
  }
}
