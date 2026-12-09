import { UNITS, type Unit } from "@/domain/schema";
import { normalizePhone } from "@/lib/auth/phone";
import { SPOKEN_LANGUAGES, isSpokenLanguage, type SpokenLanguage } from "@/lib/stt/language";

/** Checks on what the screens send. Pure, so they are unit-tested. */

const text = (value: unknown, max: number): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length >= 1 && trimmed.length <= max ? trimmed : null;
};

const optionalText = (value: unknown, max: number): string | null | undefined => {
  if (value === null || value === undefined || value === "") return null;
  return text(value, max) ?? undefined; // undefined = present but invalid
};

/** Digits with an optional leading +, spaces and dashes ignored: "+91 98765-43210". */
function phone(value: unknown, requirePlus: boolean): string | null {
  if (typeof value !== "string") return null;
  const compact = value.replace(/[\s-]/g, "");
  const pattern = requirePlus ? /^\+[1-9]\d{7,14}$/ : /^\+?\d{8,15}$/;
  return pattern.test(compact) ? compact : null;
}

export type Checked<T> = { ok: true; value: T } | { ok: false; field: string };

/** What a shop may change about itself. */
export type ShopPatch = {
  name?: string;
  owner_phone?: string | null;
  /** Free text, shown to a distributor once their link is active (Plan 04, decision 9). */
  address?: string | null;
  /** The languages its clips may be heard in, in the app's order. */
  languages?: SpokenLanguage[];
  /** The starting language: always one of `languages`. */
  language_code?: SpokenLanguage;
};

/** One free-text address line: no map and no pincode yet (decision 9). */
const ADDRESS_MAX = 300;

export function checkShopPatch(input: unknown): Checked<ShopPatch> {
  if (typeof input !== "object" || input === null) return { ok: false, field: "body" };
  const raw = input as Record<string, unknown>;
  const patch: ShopPatch = {};

  if ("shop_name" in raw) {
    const value = text(raw.shop_name, 80);
    if (!value) return { ok: false, field: "shop_name" };
    patch.name = value;
  }
  if ("owner_phone" in raw) {
    if (raw.owner_phone === null || raw.owner_phone === "") patch.owner_phone = null;
    else {
      const value = phone(raw.owner_phone, false);
      if (!value) return { ok: false, field: "owner_phone" };
      patch.owner_phone = value;
    }
  }
  if ("address" in raw) {
    const value = optionalText(raw.address, ADDRESS_MAX);
    if (value === undefined) return { ok: false, field: "address" };
    patch.address = value;
  }
  // The two change together, so the starting language is always one he speaks.
  if ("languages" in raw || "language_code" in raw) {
    const chosen = Array.isArray(raw.languages) ? raw.languages : [];
    if (chosen.length === 0 || !chosen.every(isSpokenLanguage)) return { ok: false, field: "languages" };
    if (!isSpokenLanguage(raw.language_code) || !chosen.includes(raw.language_code)) {
      return { ok: false, field: "language_code" };
    }
    patch.languages = SPOKEN_LANGUAGES.filter((code) => chosen.includes(code));
    patch.language_code = raw.language_code;
  }
  if (Object.keys(patch).length === 0) return { ok: false, field: "body" };
  return { ok: true, value: patch };
}

/** The store setup's first screen: name, address and languages, all needed (Plan 04, step 5). */
export type ShopSetup = {
  name: string;
  address: string;
  languages: SpokenLanguage[];
  language_code: SpokenLanguage;
};

export function checkShopSetup(input: unknown): Checked<ShopSetup> {
  const checked = checkShopPatch(input);
  if (!checked.ok) return checked;
  const { name, address, languages, language_code } = checked.value;
  if (!name) return { ok: false, field: "shop_name" };
  if (!address) return { ok: false, field: "address" };
  if (!languages || !language_code) return { ok: false, field: "languages" };
  return { ok: true, value: { name, address, languages, language_code } };
}

/** What a distributor may change about itself. */
export type DistributorPatch = { name?: string; whatsapp_number?: string; address?: string | null };

export function checkDistributorPatch(input: unknown): Checked<DistributorPatch> {
  if (typeof input !== "object" || input === null) return { ok: false, field: "body" };
  const raw = input as Record<string, unknown>;
  const patch: DistributorPatch = {};

  if ("name" in raw) {
    const value = text(raw.name, 80);
    if (!value) return { ok: false, field: "name" };
    patch.name = value;
  }
  if ("whatsapp_number" in raw) {
    // WhatsApp needs the country code, so the + is required here.
    const value = phone(raw.whatsapp_number, true);
    if (!value) return { ok: false, field: "whatsapp_number" };
    patch.whatsapp_number = value;
  }
  if ("address" in raw) {
    const value = optionalText(raw.address, ADDRESS_MAX);
    if (value === undefined) return { ok: false, field: "address" };
    patch.address = value;
  }
  if (Object.keys(patch).length === 0) return { ok: false, field: "body" };
  return { ok: true, value: patch };
}

/** The distributor setup's first screen: business name, address and WhatsApp number, all needed. */
export type BusinessSetup = { name: string; address: string; whatsapp_number: string };

export function checkBusinessSetup(input: unknown): Checked<BusinessSetup> {
  const checked = checkDistributorPatch(input);
  if (!checked.ok) return checked;
  const { name, address, whatsapp_number } = checked.value;
  if (!name) return { ok: false, field: "name" };
  if (!address) return { ok: false, field: "address" };
  if (!whatsapp_number) return { ok: false, field: "whatsapp_number" };
  return { ok: true, value: { name, address, whatsapp_number } };
}

/** "Mera distributor yahan nahin hai": a name, an address if known, and a mobile number. */
export type NamedDistributor = { name: string; address: string | null; phone: string };

export function checkNamedDistributor(input: unknown): Checked<NamedDistributor> {
  if (typeof input !== "object" || input === null) return { ok: false, field: "body" };
  const raw = input as Record<string, unknown>;
  const name = text(raw.name, 80);
  if (!name) return { ok: false, field: "name" };
  const address = optionalText(raw.address, ADDRESS_MAX);
  if (address === undefined) return { ok: false, field: "address" };
  const number = normalizePhone(raw.phone);
  if (!number) return { ok: false, field: "phone" };
  return { ok: true, value: { name, address, phone: number } };
}

export type ItemInput = {
  distributor_item_code?: string | null;
  brand?: string | null;
  name?: string;
  variant?: string | null;
  pack_size?: string | null;
  unit?: Unit;
  mrp?: number;
  case_size?: number | null;
  in_stock?: boolean;
  /** The picker's shelf: optional. */
  category?: string | null;
};

/**
 * A catalogue item as the distributor types it. With `creating`, name, unit
 * and MRP are required; when editing, any subset may be sent.
 */
export function checkItem(input: unknown, creating: boolean): Checked<ItemInput> {
  if (typeof input !== "object" || input === null) return { ok: false, field: "body" };
  const raw = input as Record<string, unknown>;
  const item: ItemInput = {};

  for (const [key, max] of [
    ["distributor_item_code", 40],
    ["brand", 60],
    ["variant", 60],
    ["pack_size", 30],
    ["category", 40],
  ] as const) {
    if (!(key in raw)) continue;
    const value = optionalText(raw[key], max);
    if (value === undefined) return { ok: false, field: key };
    item[key] = value;
  }

  if ("name" in raw || creating) {
    const value = text(raw.name, 120);
    if (!value) return { ok: false, field: "name" };
    item.name = value;
  }
  if ("unit" in raw || creating) {
    if (!UNITS.includes(raw.unit as Unit)) return { ok: false, field: "unit" };
    item.unit = raw.unit as Unit;
  }
  if ("mrp" in raw || creating) {
    const value = raw.mrp;
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > 100_000) {
      return { ok: false, field: "mrp" };
    }
    item.mrp = Math.round(value * 100) / 100;
  }
  if ("case_size" in raw) {
    const value = raw.case_size;
    if (value === null || value === "") item.case_size = null;
    else if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 10_000) {
      item.case_size = value;
    } else return { ok: false, field: "case_size" };
  }
  if ("in_stock" in raw) {
    if (typeof raw.in_stock !== "boolean") return { ok: false, field: "in_stock" };
    item.in_stock = raw.in_stock;
  }
  if (Object.keys(item).length === 0) return { ok: false, field: "body" };
  return { ok: true, value: item };
}

/**
 * "Add a shop": a name and the owner's mobile number, now required (Plan 04,
 * step 6). The number is how the shop is found when it signs up.
 */
export type NewShop = { name: string; phone: string };

export function checkNewShop(input: unknown): Checked<NewShop> {
  if (typeof input !== "object" || input === null) return { ok: false, field: "body" };
  const raw = input as Record<string, unknown>;
  const name = text(raw.shop_name, 80);
  if (!name) return { ok: false, field: "shop_name" };
  const number = normalizePhone(raw.owner_phone);
  if (!number) return { ok: false, field: "owner_phone" };
  return { ok: true, value: { name, phone: number } };
}

/** A spoken name for a product: lower-cased, 2 to 60 characters. */
export function checkAlias(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const alias = input.toLowerCase().replace(/\s+/g, " ").trim();
  return alias.length >= 2 && alias.length <= 60 ? alias : null;
}

/** A short note from the distributor about an order. */
export function checkNote(input: unknown): string | null | undefined {
  return optionalText(input, 300);
}
