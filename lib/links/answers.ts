import type { StoreLink } from "./types";

/** A distributor's answer to a shop's request, for the store's frame to tell. */
export type LinkAnswer = { id: string; name: string; yes: boolean };

/**
 * Which of the distributors the shop was waiting on have answered, from the
 * links as they stand now. Pure, so it is unit-tested.
 */
export function linkAnswers(waiting: { id: string; name: string }[], links: StoreLink[]): LinkAnswer[] {
  const now = new Map(links.map((link) => [link.distributor_id, link]));
  return waiting.flatMap((asked): LinkAnswer[] => {
    const link = now.get(asked.id);
    if (link?.status === "active") return [{ id: asked.id, name: link.name, yes: true }];
    if (link?.status === "declined") return [{ id: asked.id, name: link.name, yes: false }];
    return [];
  });
}
