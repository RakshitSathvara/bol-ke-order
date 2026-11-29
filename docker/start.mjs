/**
 * Starts the production server in Docker (Dockerfile, "app" target).
 */

// Next.js's self-contained server, copied next to this folder by the Dockerfile.
await import("../server.js");
