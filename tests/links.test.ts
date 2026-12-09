import { beforeEach, describe, expect, it, vi } from "vitest";
import { afterAnswer, afterAsk } from "@/lib/links/rules";
import { fakeDb, type FakeDb } from "./fakeDb";

const state: { db: FakeDb } = { db: fakeDb({}) };

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: () => state.db }));
vi.mock("@/lib/auth/guard", () => ({ forgetShop: () => {} }));

describe("a link needs the other side's yes (decision 1)", () => {
  it("makes a first tick a request", () => {
    expect(afterAsk(null, "shop")).toEqual({ status: "pending", requested_by: "shop" });
    expect(afterAsk(null, "distributor")).toEqual({ status: "pending", requested_by: "distributor" });
  });

  it("treats asking a side that already asked you as a yes", () => {
    expect(afterAsk({ status: "pending", requested_by: "distributor" }, "shop")).toEqual({
      status: "active",
      requested_by: "distributor",
    });
  });

  it("changes nothing when asked twice, or when already linked", () => {
    expect(afterAsk({ status: "pending", requested_by: "shop" }, "shop")).toBeNull();
    expect(afterAsk({ status: "active", requested_by: null }, "shop")).toBeNull();
  });

  it("lets the asker ask again after a no", () => {
    expect(afterAsk({ status: "declined", requested_by: "shop" }, "shop")).toEqual({
      status: "pending",
      requested_by: "shop",
    });
  });

  it("lets only the side that was asked answer, and only once", () => {
    const asked = { status: "pending" as const, requested_by: "shop" as const };
    expect(afterAnswer(asked, "distributor", true)).toEqual({ status: "active", requested_by: "shop" });
    expect(afterAnswer(asked, "distributor", false)).toEqual({ status: "declined", requested_by: "shop" });
    expect(afterAnswer(asked, "shop", true)).toBe("not_asked");
    expect(afterAnswer({ status: "active", requested_by: "shop" }, "distributor", false)).toBe("not_asked");
    expect(afterAnswer(null, "distributor", true)).toBe("not_asked");
  });
});

const SHOP = "shop-1";
const SHARMA = "dist-sharma";
const EMPTY = "dist-empty";
const SETTING_UP = "dist-new";

beforeEach(() => {
  state.db = fakeDb({
    distributors: [
      { id: SHARMA, name: "Sharma Traders", address: "Anand", whatsapp_number: "+910000000000", setup_done_at: "2026-11-01" },
      { id: EMPTY, name: "Empty Agency", address: null, whatsapp_number: "+910000000001", setup_done_at: "2026-12-01" },
      { id: SETTING_UP, name: "Patel Agencies", address: null, whatsapp_number: "+919825000000", setup_done_at: null },
    ],
    catalogue_items: [
      { id: "item-1", distributor_id: SHARMA, in_stock: true },
      { id: "item-2", distributor_id: EMPTY, in_stock: false },
      { id: "item-3", distributor_id: SETTING_UP, in_stock: true },
    ],
    accounts: [
      { role: "store", login_id: "+919800000001", shop_id: SHOP, distributor_id: null },
      { role: "distributor", login_id: "+919825000000", shop_id: null, distributor_id: SETTING_UP },
    ],
    shop_distributors: [],
    distributor_requests: [],
    shop_invites: [],
  });
});

describe("the link store", () => {
  it("lists only distributors that finished setup and have something in stock", async () => {
    const { listableDistributors } = await import("@/lib/links/store");
    expect((await listableDistributors()).map((distributor) => distributor.id)).toEqual([SHARMA]);
  });

  it("turns a shop's tick into a request, and refuses one not in the list", async () => {
    const { shopAsks } = await import("@/lib/links/store");
    await shopAsks(SHOP, SHARMA);
    expect(state.db.tables.shop_distributors).toMatchObject([
      { shop_id: SHOP, distributor_id: SHARMA, status: "pending", requested_by: "shop" },
    ]);
    await expect(shopAsks(SHOP, EMPTY)).rejects.toMatchObject({ code: "not_found" });
  });

  it("links at once when a distributor adds a shop that already asked it", async () => {
    const { distributorAdds, shopAsks } = await import("@/lib/links/store");
    await shopAsks(SHOP, SHARMA);
    expect(await distributorAdds(SHARMA, { name: "Ramesh", phone: "+919800000001" })).toEqual({ linked: true });
    expect(state.db.tables.shop_distributors[0]).toMatchObject({ status: "active", requested_by: "shop" });
  });

  it("keeps a shop not yet with us as an invitation, which its sign-up turns into a request", async () => {
    const { claimInvites, distributorAdds } = await import("@/lib/links/store");
    expect(await distributorAdds(SHARMA, { name: "New Kirana", phone: "+919800000009" })).toEqual({ linked: false });
    expect(state.db.tables.shop_invites).toMatchObject([{ distributor_id: SHARMA, phone: "+919800000009", status: "waiting" }]);
    expect(state.db.tables.shop_distributors).toEqual([]);

    await claimInvites("shop-9", "+919800000009");
    expect(state.db.tables.shop_distributors).toMatchObject([
      { shop_id: "shop-9", distributor_id: SHARMA, status: "pending", requested_by: "distributor" },
    ]);
    expect(state.db.tables.shop_invites[0].status).toBe("joined");
  });

  it("refuses to add a distributor's number as a shop", async () => {
    const { distributorAdds } = await import("@/lib/links/store");
    await expect(distributorAdds(SHARMA, { name: "X", phone: "+919825000000" })).rejects.toMatchObject({
      code: "not_a_shop",
    });
  });

  it("notes a missing distributor for the team, and links it when the number signs up", async () => {
    const { claimRequests, requestDistributor } = await import("@/lib/links/store");
    const named = { name: "Shah Traders", address: null, phone: "+919825011111" };
    expect(await requestDistributor(SHOP, named)).toEqual({ linked: false });
    expect(state.db.tables.distributor_requests).toMatchObject([{ shop_id: SHOP, status: "waiting" }]);

    await claimRequests("dist-shah", "+919825011111");
    expect(state.db.tables.shop_distributors).toMatchObject([
      { shop_id: SHOP, distributor_id: "dist-shah", status: "pending", requested_by: "shop" },
    ]);
    expect(state.db.tables.distributor_requests[0].status).toBe("joined");
  });

  it("asks at once when the named number is already a distributor with us", async () => {
    const { requestDistributor } = await import("@/lib/links/store");
    const named = { name: "Patel Agencies", address: null, phone: "+919825000000" };
    expect(await requestDistributor(SHOP, named)).toEqual({ linked: true });
    expect(state.db.tables.shop_distributors).toMatchObject([
      { shop_id: SHOP, distributor_id: SETTING_UP, status: "pending", requested_by: "shop" },
    ]);
    await expect(
      requestDistributor(SHOP, { name: "Me", address: null, phone: "+919800000001" }),
    ).rejects.toMatchObject({ code: "not_a_distributor" });
  });

  it("lets a declined shop ask again, and only the asked side answer", async () => {
    const { distributorAnswers, shopAnswers, shopAsks } = await import("@/lib/links/store");
    await shopAsks(SHOP, SHARMA);
    await expect(shopAnswers(SHOP, SHARMA, true)).rejects.toMatchObject({ code: "not_asked" });
    await distributorAnswers(SHARMA, SHOP, false);
    expect(state.db.tables.shop_distributors[0]).toMatchObject({ status: "declined" });
    await shopAsks(SHOP, SHARMA);
    expect(state.db.tables.shop_distributors[0]).toMatchObject({ status: "pending", requested_by: "shop", decided_at: null });
    await distributorAnswers(SHARMA, SHOP, true);
    expect(state.db.tables.shop_distributors[0]).toMatchObject({ status: "active" });
  });
});
