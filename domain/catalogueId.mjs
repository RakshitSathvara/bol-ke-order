import { createHash } from "node:crypto";

/**
 * Stable id for a catalogue row, derived from its code (e.g. "BKO-0001").
 * Reloading the CSV keeps every id, so order lines and aliases stay attached.
 * Plain JavaScript so the loader script and the app share one definition.
 *
 * @param {string} code
 * @returns {string} a UUID
 */
export function catalogueIdForCode(code) {
  const hex = createHash("md5").update(`bko-catalogue:${code}`).digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}
