import "server-only";
import { parseEnv, type Env } from "./env.schema";

let cached: Env | undefined;

/** Validated server environment. Never import this from client code. */
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
