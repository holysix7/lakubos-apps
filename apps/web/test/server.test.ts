import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { createPairingCode, loginOwner, pairDevice, registerOwner, type Store } from "~/lib/auth.server";
import { type Db, openDb } from "~/lib/db.server";
import { dailySummary, listProducts, listSales, parseDay, salesCsv } from "~/lib/reports.server";
import { applyRevenueCatEvent, getEntitlement } from "~/lib/subscription.server";
import { applyEvents } from "~/lib/sync.server";

let db: Db;
let store: Store;
let device: { id: string; storeId: string };

beforeEach(async () => {
  db = openDb(":memory:");
  await registerOwner(db, {
    storeName: "Toko A",
    email: "A@x.id",
    password: "rahasia-banget",
    utcOffsetMinutes: 420,
  });
  store = db.prepare("SELECT id, name, utc_offset_minutes FROM stores").get() as unknown as Store;
  device = { id: "d1", storeId: store.id };
});

function sale(over: Record<string, unknown> = {}) {
  const productId = randomUUID();
  return {
    id: randomUUID(),
    type: "SALE_CREATED",
    payload: {
      id: randomUUID(),
      number: "20261222-0001",
      shiftId: randomUUID(),
      cashierName: "Siti",
      discount: 500,
      total: 9500,
      paid: 10000,
      createdAt: "2026-12-21T18:00:00.000Z",
      items: [{ id: randomUUID(), productId, name: "Kopi", price: 5000, cost: 3000, qty: 2 }],
      ...over,
    },
  };
}

describe("akun", () => {
  it("login tidak peduli huruf besar, tolak password salah dan email dobel", async () => {
    expect(await loginOwner(db, "a@X.id", "rahasia-banget")).toBeTypeOf("string");
    expect(await loginOwner(db, "a@x.id", "salah")).toBeNull();
    expect(
      await registerOwner(db, { storeName: "B", email: "a@x.id", password: "x", utcOffsetMinutes: 420 }),
    ).toBeNull();
  });
  it("kunci login setelah 10 kali gagal", async () => {
    for (let i = 0; i < 10; i++) await loginOwner(db, "kunci@x.id", "salah");
    expect(await loginOwner(db, "kunci@x.id", "salah")).toBe("LOCKED");
  });
  it("kode HP sekali pakai dan bisa kedaluwarsa", () => {
    const code = createPairingCode(db, store.id);
    expect(pairDevice(db, code, "HP 1")?.storeId).toBe(store.id);
    expect(pairDevice(db, code, "HP 2")).toBeNull();
    expect(pairDevice(db, createPairingCode(db, store.id, 0), "HP 3")).toBeNull();
  });
});

describe("sync", () => {
  it("event yang dikirim ulang tidak dihitung dua kali", () => {
    const e = sale();
    expect(applyEvents(db, device, [e]).results[0]?.status).toBe("ACCEPTED");
    expect(applyEvents(db, device, [e]).results[0]?.status).toBe("DUPLICATE");
    // 18.00 UTC = 01.00 WIB hari berikutnya
    expect(dailySummary(db, store, "2026-12-22")).toMatchObject({
      transactions: 1,
      revenue: 9500,
      grossProfit: 3500,
      items: 2,
    });
    expect(dailySummary(db, store, "2026-12-21").transactions).toBe(0);
  });
  it("tolak total yang dimanipulasi tanpa menahan event lain", () => {
    const [bad, broken, good] = [sale({ total: 1 }), { id: randomUUID(), type: "NGAWUR" }, sale()];
    expect(applyEvents(db, device, [bad, broken, good]).results.map((r) => r.status)).toEqual([
      "REJECTED",
      "REJECTED",
      "ACCEPTED",
    ]);
    expect(listSales(db, store, "2026-12-22")).toHaveLength(1);
  });
  it("void mengembalikan stok sekali saja", () => {
    const s = sale();
    const productId = s.payload.items[0]!.productId;
    const product = {
      id: randomUUID(),
      type: "PRODUCT_SAVED",
      payload: { id: productId, sku: null, name: "Kopi", price: 5000, cost: 3000, active: true },
    };
    const stock = {
      id: randomUUID(),
      type: "STOCK_MOVED",
      payload: {
        id: randomUUID(),
        productId,
        type: "INITIAL",
        qty: 10,
        note: "",
        createdAt: "2026-12-21T17:00:00.000Z",
      },
    };
    const voided = () => ({
      id: randomUUID(),
      type: "SALE_VOIDED",
      payload: {
        saleId: s.payload.id,
        reason: "Salah",
        approvedBy: "Bos",
        voidedAt: "2026-12-21T18:05:00.000Z",
      },
    });
    applyEvents(db, device, [product, stock, s]);
    expect(listProducts(db, store.id)[0]?.stock).toBe(8);
    expect(applyEvents(db, device, [voided(), voided()]).results.map((r) => r.status)).toEqual([
      "ACCEPTED",
      "REJECTED",
    ]);
    expect(listProducts(db, store.id)[0]?.stock).toBe(10);
    expect(dailySummary(db, store, "2026-12-22").revenue).toBe(0);
  });
  it("toko lain tidak bisa void transaksi toko ini", async () => {
    const s = sale();
    applyEvents(db, device, [s]);
    const other = { id: "d2", storeId: "toko-lain" };
    const v = {
      id: randomUUID(),
      type: "SALE_VOIDED",
      payload: { saleId: s.payload.id, reason: "x", approvedBy: "x", voidedAt: "2026-12-21T18:05:00.000Z" },
    };
    expect(applyEvents(db, other, [v]).results[0]?.status).toBe("REJECTED");
  });
});

describe("langganan", () => {
  const event = (type: string, at: number, expires: number | null, id = randomUUID() as string) => ({
    id,
    type,
    event_timestamp_ms: at,
    app_user_id: store.id,
    entitlement_ids: ["pro"],
    expiration_at_ms: expires,
  });
  it("aktif, dibatalkan tapi tetap jalan, lalu habis", () => {
    expect(getEntitlement(db, store.id).plan).toBe("FREE");
    applyRevenueCatEvent(db, event("INITIAL_PURCHASE", 1, 1000));
    applyRevenueCatEvent(db, event("CANCELLATION", 2, 1000));
    expect(getEntitlement(db, store.id, 999).plan).toBe("PRO");
    expect(getEntitlement(db, store.id, 1000).plan).toBe("FREE");
    applyRevenueCatEvent(db, event("EXPIRATION", 3, 1000));
    expect(getEntitlement(db, store.id, 999).plan).toBe("FREE");
  });
  it("abaikan event telat, dobel, dan toko yang tidak dikenal", () => {
    applyRevenueCatEvent(db, event("RENEWAL", 10, 5000, "x"));
    expect(applyRevenueCatEvent(db, event("EXPIRATION", 5, 1000))).toBe("IGNORED");
    expect(applyRevenueCatEvent(db, event("RENEWAL", 10, 5000, "x"))).toBe("IGNORED");
    expect(applyRevenueCatEvent(db, { ...event("RENEWAL", 20, 9000), app_user_id: "$RCAnonymousID:1" })).toBe(
      "IGNORED",
    );
    expect(getEntitlement(db, store.id, 4000).plan).toBe("PRO");
  });
});

it("tanggal ngawur jatuh ke default dan CSV aman dari rumus", () => {
  expect(parseDay("2026-02-31", "2026-12-22")).toBe("2026-12-22");
  applyEvents(db, device, [sale({ cashierName: "=HYPERLINK(1)" })]);
  expect(salesCsv(listSales(db, store, "2026-12-22"))).toContain("'=HYPERLINK(1)");
});
