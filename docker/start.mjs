/**
 * Starts the production server in Docker (Dockerfile, "app" target).
 *
 * Session cookies need a secret to sign them. When none is given, as in the
 * judges' setup, one is made for this run: everyone is signed out when the
 * container restarts, which is fine for a local copy.
 */
import { randomBytes } from "node:crypto";

if (!process.env.SESSION_SECRET) {
  process.env.SESSION_SECRET = randomBytes(48).toString("base64url");
}

// Next.js's self-contained server, copied next to this folder by the Dockerfile.
await import("../server.js");
