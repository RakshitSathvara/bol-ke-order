import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_DISTRIBUTOR_ID, DEMO_SECOND_DISTRIBUTOR_ID, DEMO_SHOP_ID, DISTRIBUTOR_COOKIE } from "@/domain/demo";
import { SEEN_COOKIE, SESSION_COOKIE, signSession, type Site } from "@/lib/auth/session";
import { fakeDb, type FakeDb } from "./fakeDb";

// Placeholders only (CONTRIBUTING, rule 1).
const SECRET = "test-secret-that-is-at-least-32-characters";

const state: { cookies: Map<string, string>; env: Record<string, string | undefined>; db: FakeDb } = {
  cookies: new Map(),
  env: {},
  db: fakeDb({}),
};

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (state.cookies.has(name) ? { name, value: state.cookies.get(name) } : undefined),
  }),
}));
vi.mock("@/lib/env", () => ({ env: () => state.env }));
vi.mock("@/lib/db", () => ({ db: () => state.db }));

const SHOP_A = "00000000-0000-4000-8000-0000000000a1";
const SHOP_B = "00000000-0000-4000-8000-0000000000b1";
const NEW_DISTRIBUTOR = "00000000-0000-4000-8000-0000000000d1";

const link = (shopId: string, distributor: { id: string; name: string }, status: string, at: string) => ({
  shop_id: shopId,
  distributor_id: distributor.id,
  status,
  created_at: at,
  distributors: distributor,
});
const sharma = { id: DEMO_DISTRIBUTOR_ID, name: "Sharma Traders" };
const gupta = { id: DEMO_SECOND_DISTRIBUTOR_ID, name: "Gupta Agency" };
const newOne = { id: NEW_DISTRIBUTOR, name: "Patel Agencies" };

function signIn(site: Site, accountId: string, ready = true) {
  state.cookies.set(SESSION_COOKIE[site], signSession({ accountId, site, ready }, SECRET));
}

async function guard() {
  return import("@/lib/auth/guard");
}

beforeEach(() => {
  vi.resetModules(); // a fresh 30-second memory for each case
  state.cookies = new Map();
  state.env = { SESSION_SECRET: SECRET, DEMO_PASSCODE: "000000" };
  state.db = fakeDb({
    accounts: [
      { id: "acc-a", role: "store", login_id: "+919800000001", shop_id: SHOP_A, distributor_id: null },
      { id: "acc-b", role: "store", login_id: "+919800000002", shop_id: SHOP_B, distributor_id: null },
      { id: "acc-new", role: "store", login_id: "+919800000003", shop_id: null, distributor_id: null },
      { id: "acc-d", role: "distributor", login_id: "+919800000004", shop_id: null, distributor_id: NEW_DISTRIBUTOR },
    ],
    shop_distributors: [
      link(DEMO_SHOP_ID, sharma, "active", "2026-11-01"),
      link(DEMO_SHOP_ID, gupta, "active", "2026-11-02"),
      link(SHOP_A, sharma, "active", "2026-12-09T10:00"),
      link(SHOP_A, gupta, "pending", "2026-12-09T10:01"),
      link(SHOP_A, newOne, "declined", "2026-12-09T10:02"),
      link(SHOP_B, newOne, "pending", "2026-12-09T10:03"),
    ],
  });
});

describe("storeScope", () => {
  it("gives a store session its own shop and that shop's active distributors only", async () => {
    signIn("store", "acc-a");
    const { storeScope } = await guard();
    expect(await storeScope()).toEqual({ shopId: SHOP_A, distributors: [sharma], demo: false });
  });

  it("gives the demo, as today, to a visitor with no session, and says so", async () => {
    const { storeScope } = await guard();
    expect(await storeScope()).toEqual({ shopId: DEMO_SHOP_ID, distributors: [sharma, gupta], demo: true });
  });

  it("keeps two shops apart within the same 30 seconds", async () => {
    const { storeScope } = await guard();
    signIn("store", "acc-a");
    expect((await storeScope())?.shopId).toBe(SHOP_A);
    signIn("store", "acc-b");
    expect(await storeScope()).toEqual({ shopId: SHOP_B, distributors: [], demo: false });
    signIn("store", "acc-a");
    expect((await storeScope())?.distributors).toEqual([sharma]);
  });

  it("still gives a signed-in shop with no active distributor a scope, with an empty list", async () => {
    signIn("store", "acc-b");
    const { storeScope } = await guard();
    expect(await storeScope()).toEqual({ shopId: SHOP_B, distributors: [], demo: false });
  });

  it("gives nothing to an account with no shop yet, which only the setup serves", async () => {
    signIn("store", "acc-new", false);
    const { signedInAccount, storeScope } = await guard();
    expect(await storeScope()).toBeNull();
    expect(await signedInAccount("store")).toEqual({
      id: "acc-new",
      site: "store",
      phone: "+919800000003",
      shopId: null,
      distributorId: null,
    });
  });

  it("gives nothing, not the demo, to a device that signed in before", async () => {
    state.cookies.set(SEEN_COOKIE.store, "1");
    const { storeScope } = await guard();
    expect(await storeScope()).toBeNull();
  });

  it("gives nothing for a session whose account is gone or on the other site", async () => {
    signIn("store", "acc-d");
    const { storeScope } = await guard();
    expect(await storeScope()).toBeNull();
  });

  it("throws on a database error rather than answering as if signed out", async () => {
    signIn("store", "acc-a");
    const failing = { data: null, error: { code: "57014" } };
    state.db = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => failing }) }) }) } as unknown as FakeDb;
    const { storeScope } = await guard();
    await expect(storeScope()).rejects.toThrow(/account lookup failed/);
  });

  it("puts everyone in the demo while sign-in is off", async () => {
    signIn("store", "acc-a");
    state.env = {};
    const { signedInAccount, storeScope } = await guard();
    expect((await storeScope())?.shopId).toBe(DEMO_SHOP_ID);
    expect(await signedInAccount("store")).toBeNull();
  });

  it("sees a change after forgetShop", async () => {
    signIn("store", "acc-a");
    const { forgetShop, storeScope } = await guard();
    expect((await storeScope())?.distributors).toEqual([sharma]);
    const pending = state.db.tables.shop_distributors.find(
      (row) => row.shop_id === SHOP_A && row.distributor_id === DEMO_SECOND_DISTRIBUTOR_ID,
    )!;
    pending.status = "active";
    expect((await storeScope())?.distributors).toEqual([sharma]); // kept for 30 seconds
    forgetShop(SHOP_A);
    expect((await storeScope())?.distributors).toEqual([sharma, gupta]);
  });
});

describe("distributorScope", () => {
  it("gives a distributor session its own distributor, whatever the picker says", async () => {
    signIn("distributor", "acc-d");
    state.cookies.set(DISTRIBUTOR_COOKIE, DEMO_SECOND_DISTRIBUTOR_ID);
    const { distributorScope } = await guard();
    expect(await distributorScope()).toEqual({ distributorId: NEW_DISTRIBUTOR, demo: false });
  });

  it("lets the demo's picker open only the two demo distributors", async () => {
    const { distributorScope } = await guard();
    expect(await distributorScope()).toEqual({ distributorId: DEMO_DISTRIBUTOR_ID, demo: true });
    state.cookies.set(DISTRIBUTOR_COOKIE, DEMO_SECOND_DISTRIBUTOR_ID);
    expect(await distributorScope()).toEqual({ distributorId: DEMO_SECOND_DISTRIBUTOR_ID, demo: true });
    state.cookies.set(DISTRIBUTOR_COOKIE, NEW_DISTRIBUTOR);
    expect(await distributorScope()).toEqual({ distributorId: DEMO_DISTRIBUTOR_ID, demo: true });
  });

  it("gives nothing to a device that signed in before, or a store session", async () => {
    state.cookies.set(SEEN_COOKIE.distributor, "1");
    const { distributorScope } = await guard();
    expect(await distributorScope()).toBeNull();
    state.cookies = new Map();
    signIn("store", "acc-a");
    state.cookies.set(SESSION_COOKIE.distributor, state.cookies.get(SESSION_COOKIE.store)!);
    expect(await distributorScope()).toBeNull();
  });
});
