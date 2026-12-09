import type { SpokenLanguage } from "@/lib/stt/language";

/** What the setup screens read (Plan 04, steps 5 and 6). Shared by routes and the browser. */

export type StoreSetupState = {
  /** The number signed in with: the owner's phone. */
  phone: string;
  /** Null until the first screen is saved. */
  shop: { name: string; address: string | null; languages: SpokenLanguage[]; language_code: SpokenLanguage } | null;
  done: boolean;
};

export type DistributorSetupState = {
  phone: string;
  business: { name: string; address: string | null; whatsapp_number: string } | null;
  done: boolean;
};
