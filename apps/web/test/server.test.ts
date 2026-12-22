import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPairingCode, loginOwner, pairDevice, registerOwner, type Store } from "~/lib/auth.server";
import type { Db } from "~/lib/db.server";
import { dailySummary, listProducts, listSales, parseDay, salesCsv } from "~/lib/reports.server";
import { stores, webhookEvents } from "~/lib/schema.server";
import { applyRevenueCatEvent, getEntitlement } from "~/lib/subscription.server";
import { applyEvents } from "~/lib/sync.server";

// Postgres sungguhan di dalam proses tes, lewat migration yang sama dengan production.
const client = new PGlite();
const db: Db = drizzle({ client, casing: "snake_case" });
let store: Store;
let device: { id: string; storeId: string };

beforeAll(async () => {
  await migrate(drizzle({ client }), { migrationsFolder: "db/migrations" });
}, 30_000);
afterAll(() => client.close());

beforeEach(async () => {
  await db.delete(stores);
  await db.delete(webhookEvents);
  await registerOwner(db, {
    storeName: "Toko A",
    email: "A@x.id",
    password: "rahasia-banget",
    utcOffsetMinutes: 420,
  });
  store = (await db.select().from(stores))[0]!;
  device = { id: randomUUID(), storeId: store.id };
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
  it("kode HP sekali pakai dan bisa kedaluwarsa", async () => {
    const code = await createPairingCode(db, store.id);
    expect((await pairDevice(db, code, "HP 1"))?.storeId).toBe(store.id);
    expect(await pairDevice(db, code, "HP 2")).toBeNull();
    expect(await pairDevice(db, await createPairingCode(db, store.id, 0), "HP 3")).toBeNull();
  });
});

describe("sync", () => {
  it("event yang dikirim ulang tidak dihitung dua kali", async () => {
    const e = sale();
    expect((await applyEvents(db, device, [e])).results[0]?.status).toBe("ACCEPTED");
    expect((await applyEvents(db, device, [e])).results[0]?.status).toBe("DUPLICATE");
    // 18.00 UTC = 01.00 WIB hari berikutnya
    expect(await dailySummary(db, store, "2026-12-22")).toMatchObject({
      transactions: 1,
      revenue: 9500,
      grossProfit: 3500,
      items: 2,
    });
    expect((await dailySummary(db, store, "2026-12-21")).transactions).toBe(0);
  });
  it("tolak total yang dimanipulasi tanpa menahan event lain", async () => {
    const [bad, broken, good] = [sale({ total: 1 }), { id: randomUUID(), type: "NGAWUR" }, sale()];
    expect((await applyEvents(db, device, [bad, broken, good])).results.map((r) => r.status)).toEqual([
      "REJECTED",
      "REJECTED",
      "ACCEPTED",
    ]);
    expect(await listSales(db, store, "2026-12-22")).toHaveLength(1);
  });
  it("data yang ditolak Postgres tidak menahan event lain", async () => {
    // Karakter NUL lolos validasi, tapi Postgres tidak bisa menyimpannya.
    const { results } = await applyEvents(db, device, [sale({ cashierName: "Si\u0000ti" }), sale()]);
    expect(results.map((r) => r.status)).toEqual(["REJECTED", "ACCEPTED"]);
  });
  it("angka di atas batas integer tetap utuh", async () => {
    const big = 900_000_000_000;
    const items = [{ id: randomUUID(), productId: randomUUID(), name: "Emas", price: big, cost: 1, qty: 1 }];
    await applyEvents(db, device, [sale({ discount: 0, total: big, paid: big, items })]);
    expect((await dailySummary(db, store, "2026-12-22")).revenue).toBe(big);
    expect((await listSales(db, store, "2026-12-22"))[0]).toMatchObject({
      total: big,
      createdAt: "2026-12-21T18:00:00.000Z",
    });
  });
  it("void mengembalikan stok sekali saja", async () => {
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
    await applyEvents(db, device, [product, stock, s]);
    expect((await listProducts(db, store.id))[0]?.stock).toBe(8);
    expect((await applyEvents(db, device, [voided(), voided()])).results.map((r) => r.status)).toEqual([
      "ACCEPTED",
      "REJECTED",
    ]);
    expect((await listProducts(db, store.id))[0]?.stock).toBe(10);
    expect((await dailySummary(db, store, "2026-12-22")).revenue).toBe(0);
  });
  it("toko lain tidak bisa void transaksi toko ini", async () => {
    const s = sale();
    await applyEvents(db, device, [s]);
    const other = { id: randomUUID(), storeId: randomUUID() };
    const v = {
      id: randomUUID(),
      type: "SALE_VOIDED",
      payload: { saleId: s.payload.id, reason: "x", approvedBy: "x", voidedAt: "2026-12-21T18:05:00.000Z" },
    };
    expect((await applyEvents(db, other, [v])).results[0]?.status).toBe("REJECTED");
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
  it("aktif, dibatalkan tapi tetap jalan, lalu habis", async () => {
    expect((await getEntitlement(db, store.id)).plan).toBe("FREE");
    await applyRevenueCatEvent(db, event("INITIAL_PURCHASE", 1, 1000));
    await applyRevenueCatEvent(db, event("CANCELLATION", 2, 1000));
    expect((await getEntitlement(db, store.id, 999)).plan).toBe("PRO");
    expect((await getEntitlement(db, store.id, 1000)).plan).toBe("FREE");
    await applyRevenueCatEvent(db, event("EXPIRATION", 3, 1000));
    expect((await getEntitlement(db, store.id, 999)).plan).toBe("FREE");
  });
  it("abaikan event telat, dobel, dan toko yang tidak dikenal", async () => {
    await applyRevenueCatEvent(db, event("RENEWAL", 10, 5000, "x"));
    expect(await applyRevenueCatEvent(db, event("EXPIRATION", 5, 1000))).toBe("IGNORED");
    expect(await applyRevenueCatEvent(db, event("RENEWAL", 10, 5000, "x"))).toBe("IGNORED");
    expect(
      await applyRevenueCatEvent(db, { ...event("RENEWAL", 20, 9000), app_user_id: "$RCAnonymousID:1" }),
    ).toBe("IGNORED");
    expect((await getEntitlement(db, store.id, 4000)).plan).toBe("PRO");
  });
});

it("tanggal ngawur jatuh ke default dan CSV aman dari rumus", async () => {
  expect(parseDay("2026-02-31", "2026-12-22")).toBe("2026-12-22");
  await applyEvents(db, device, [sale({ cashierName: "=HYPERLINK(1)" })]);
  expect(salesCsv(await listSales(db, store, "2026-12-22"))).toContain("'=HYPERLINK(1)");
});
