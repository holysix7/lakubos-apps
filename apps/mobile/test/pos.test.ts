import { type StoreSnapshot, type SyncEvent, syncEvent } from "@lakubos/schema";
import { beforeEach, describe, expect, it } from "vitest";
import type { Ctx } from "../src/data/context";
import { migrate } from "../src/data/migrations";
import { outboxStatus, pushOutbox } from "../src/data/outbox";
import { applyCatalog, countStock, getProduct, listProducts, saveProduct } from "../src/data/products";
import { createSale, dailyReport, getSale, voidSale } from "../src/data/sales";
import { getPlan, getSetting, savePurchasedEntitlement, saveServerEntitlement } from "../src/data/settings";
import { closeShift, moveCash, openShift } from "../src/data/shifts";
import { wipeStore } from "../src/data/store";
import {
  applySnapshot,
  findUser,
  hasLocalPin,
  listUsers,
  savePin,
  type User,
  verifyPin,
} from "../src/data/users";
import { testCtx } from "./helpers";

let clock: { now: Date };
let ctx: Ctx;
let owner: User;
let cashier: User;
let kopi: string;
let snapshot: StoreSnapshot;

beforeEach(async () => {
  clock = { now: new Date(2026, 11, 22, 10, 0) };
  ctx = await testCtx(clock);
  const member = { active: true, pinVersion: 1 };
  snapshot = {
    store: { id: ctx.uuid(), name: "Toko", code: "TOKO1234" },
    staff: [
      { ...member, id: ctx.uuid(), username: "owner", name: "Bos", role: "OWNER" },
      { ...member, id: ctx.uuid(), username: "siti", name: "Siti", role: "CASHIER" },
    ],
    entitlement: { plan: "FREE", expiresAt: null },
  };
  await applySnapshot(ctx, snapshot);
  owner = (await findUser(ctx, snapshot.staff[0]!.id))!;
  cashier = (await findUser(ctx, snapshot.staff[1]!.id))!;
  await savePin(ctx, owner.id, "123456", 1);
  kopi = await saveProduct(ctx, owner.id, {
    sku: "899",
    name: "Kopi",
    price: 5000,
    cost: 3000,
    active: true,
    initialStock: 10,
  });
});

const sell = (qty: number, id = ctx.uuid(), over = {}) =>
  createSale(ctx, {
    id,
    userId: cashier.id,
    lines: [{ productId: kopi, qty }],
    discount: 0,
    paid: 100000,
    shownTotal: qty * 5000,
    ...over,
  }).then(() => id);

describe("penjualan", () => {
  it("wajib buka shift", async () => {
    await expect(sell(1)).rejects.toThrow("Buka shift");
  });
  it("klik bayar berkali-kali tetap satu transaksi", async () => {
    await openShift(ctx, cashier.id, 50000);
    const id = ctx.uuid();
    await Promise.all([sell(2, id), sell(2, id), sell(2, id)]);
    expect((await getProduct(ctx, kopi))?.stock).toBe(8);
    expect(await dailyReport(ctx, clock.now)).toMatchObject({
      transactions: 1,
      revenue: 10000,
      grossProfit: 4000,
      itemsSold: 2,
    });
    expect((await getSale(ctx, id))?.number).toBe("20261222-0001");
  });
  it("stok kurang, uang kurang, dan harga berubah tidak mengubah apa pun", async () => {
    await openShift(ctx, cashier.id, 0);
    await expect(sell(11)).rejects.toThrow("Stok Kopi tinggal 10");
    await expect(sell(1, undefined, { paid: 4000 })).rejects.toThrow("kurang");
    await expect(sell(1, undefined, { shownTotal: 4500 })).rejects.toThrow("Harga berubah");
    expect((await getProduct(ctx, kopi))?.stock).toBe(10);
    expect((await dailyReport(ctx, clock.now)).transactions).toBe(0);
  });
  it("harga lama tetap tersimpan setelah harga naik", async () => {
    await openShift(ctx, cashier.id, 0);
    const id = await sell(1);
    await saveProduct(ctx, owner.id, {
      id: kopi,
      sku: "899",
      name: "Kopi",
      price: 9000,
      cost: 7000,
      active: true,
    });
    expect((await getSale(ctx, id))?.items[0]).toMatchObject({ price: 5000, cost: 3000 });
    expect((await dailyReport(ctx, clock.now)).grossProfit).toBe(2000);
  });
});

describe("void", () => {
  it("butuh owner/admin, stok balik, dan cuma sekali", async () => {
    await openShift(ctx, cashier.id, 0);
    const id = await sell(3);
    await expect(voidSale(ctx, id, cashier.id, "Salah")).rejects.toThrow("akses");
    await voidSale(ctx, id, owner.id, "Salah");
    await expect(voidSale(ctx, id, owner.id, "Salah")).rejects.toThrow("sudah dibatalkan");
    expect((await getProduct(ctx, kopi))?.stock).toBe(10);
    expect(await dailyReport(ctx, clock.now)).toMatchObject({ revenue: 0, voids: 1 });
  });
  it("tidak bisa setelah shift ditutup", async () => {
    await openShift(ctx, cashier.id, 0);
    const id = await sell(1);
    await closeShift(ctx, cashier.id, 5000, "");
    await expect(voidSale(ctx, id, owner.id, "Salah")).rejects.toThrow("ditutup");
  });
});

describe("shift", () => {
  it("hitung kas dan wajib catatan kalau selisih", async () => {
    await openShift(ctx, cashier.id, 50000);
    await expect(openShift(ctx, owner.id, 0)).rejects.toThrow("Masih ada shift");
    await sell(2);
    const voided = await sell(1);
    await voidSale(ctx, voided, owner.id, "Salah");
    await moveCash(ctx, cashier.id, "IN", 20000, "Tukar receh");
    await moveCash(ctx, cashier.id, "OUT", 5000, "Beli plastik");
    await expect(moveCash(ctx, cashier.id, "OUT", 999999, "x")).rejects.toThrow("tidak cukup");
    await expect(closeShift(ctx, cashier.id, 74000, "")).rejects.toThrow("kurang Rp1.000");
    expect(await closeShift(ctx, cashier.id, 74000, "Kembalian salah")).toEqual({
      expected: 75000,
      counted: 74000,
      difference: -1000,
    });
    await openShift(ctx, cashier.id, 0);
  });
});

describe("akses dan paket", () => {
  it("kasir tidak bisa ubah produk", async () => {
    await expect(countStock(ctx, cashier.id, kopi, 5, "")).rejects.toThrow("akses");
  });
  it("PIN dikunci setelah 5 kali salah", async () => {
    for (let i = 0; i < 5; i++) await expect(verifyPin(ctx, owner.id, "000000")).rejects.toThrow("PIN salah");
    await expect(verifyPin(ctx, owner.id, "123456")).rejects.toThrow("Terlalu banyak");
    clock.now = new Date(clock.now.getTime() + 31_000);
    expect((await verifyPin(ctx, owner.id, "123456")).name).toBe("Bos");
  });
  it("Pro langsung aktif setelah bayar dan tetap jalan saat offline", async () => {
    const expiresAt = clock.now.getTime() + 1000;
    await savePurchasedEntitlement(ctx, { plan: "PRO", expiresAt });
    await saveServerEntitlement(ctx, { plan: "FREE", expiresAt: null }); // webhook belum sampai
    expect(await getPlan(ctx)).toBe("PRO");
    clock.now = new Date(expiresAt + 86_400_000);
    expect(await getPlan(ctx)).toBe("PRO");
    clock.now = new Date(expiresAt + 4 * 86_400_000);
    expect(await getPlan(ctx)).toBe("FREE");
  });
  it("PIN tetap berlaku offline sampai diganti di server", async () => {
    await applySnapshot(ctx, snapshot);
    expect((await verifyPin(ctx, owner.id, "123456")).name).toBe("Bos");
    snapshot.staff[0]!.pinVersion = 2;
    await applySnapshot(ctx, snapshot);
    expect(await hasLocalPin(ctx, owner.id)).toBe(false);
    await expect(verifyPin(ctx, owner.id, "123456")).rejects.toThrow("PIN salah");
    // Percobaan salah tadi tidak boleh terbawa ke tes lain.
    await savePin(ctx, owner.id, "654321", 2);
    await verifyPin(ctx, owner.id, "654321");
  });
  it("kasir yang dinonaktifkan tidak bisa jualan, tapi transaksinya tetap ada", async () => {
    await openShift(ctx, cashier.id, 0);
    const id = await sell(1);
    snapshot.staff[1]!.active = false;
    await applySnapshot(ctx, snapshot);
    await expect(sell(1)).rejects.toThrow("akses");
    expect(await listUsers(ctx)).toHaveLength(1);
    expect((await getSale(ctx, id))?.cashier).toBe("Siti");
  });
  it("pencarian memperlakukan % sebagai huruf biasa, SKU tidak boleh dobel", async () => {
    expect(await listProducts(ctx, "%")).toHaveLength(0);
    expect(await listProducts(ctx, "kop")).toHaveLength(1);
    expect(await listProducts(ctx, "", true, { limit: 50, offset: 1 })).toHaveLength(0);
    await expect(
      saveProduct(ctx, owner.id, { sku: "899", name: "Teh", price: 1000, cost: 0, active: true }),
    ).rejects.toThrow("sudah dipakai");
  });
});

describe("sync", () => {
  it("semua event sesuai schema, urut, dan dikirim ulang kalau gagal", async () => {
    await openShift(ctx, cashier.id, 0);
    await voidSale(ctx, await sell(1), owner.id, "Salah");
    await closeShift(ctx, cashier.id, 0, "");
    await expect(
      pushOutbox(ctx, async () => {
        throw new Error("offline");
      }),
    ).rejects.toThrow("offline");
    const sent: Array<SyncEvent> = [];
    await pushOutbox(ctx, async (events) => {
      sent.push(...events.map((e) => syncEvent.parse(e)));
      return { results: events.map((e) => ({ id: e.id, status: "ACCEPTED" })) };
    });
    expect(sent.map((e) => e.type)).toEqual([
      "PRODUCT_SAVED",
      "STOCK_MOVED",
      "SHIFT_OPENED",
      "SALE_CREATED",
      "SALE_VOIDED",
      "SHIFT_CLOSED",
    ]);
    expect(await outboxStatus(ctx)).toMatchObject({ pending: 0, rejected: 0 });
  });

  const accept = (events: Array<SyncEvent>) =>
    Promise.resolve({ results: events.map((e) => ({ id: e.id, status: "ACCEPTED" as const })) });
  const item = (over = {}) => ({
    id: ctx.uuid(),
    sku: null as string | null,
    name: "Teh",
    price: 4000,
    cost: 2000,
    active: true,
    stock: 7,
    imageId: null as string | null,
    ...over,
  });

  it("produk dari server masuk ke HP dan bisa dijual", async () => {
    const teh = item({ sku: "111" });
    await applyCatalog(ctx, { version: "v1", items: [teh] });
    expect(await getProduct(ctx, teh.id)).toMatchObject({ name: "Teh", stock: 7, active: 1, sku: "111" });
    expect(await getSetting(ctx, "catalogVersion")).toBe("v1");
    const imageId = ctx.uuid();
    await applyCatalog(ctx, { version: "v1", items: [{ ...teh, imageId }] });
    expect((await getProduct(ctx, teh.id))?.image_id).toBe(imageId);
    // Mengubah data produk di HP tidak menghilangkan fotonya.
    await saveProduct(ctx, owner.id, { ...teh, sku: "111", name: "Teh" });
    expect((await getProduct(ctx, teh.id))?.image_id).toBe(imageId);
    await pushOutbox(ctx, accept);
    await openShift(ctx, cashier.id, 0);
    await sell(1, ctx.uuid(), { lines: [{ productId: teh.id, qty: 2 }], shownTotal: 8000 });
    expect((await getProduct(ctx, teh.id))?.stock).toBe(5);
  });
  it("katalog server tidak menghapus penjualan dan perubahan yang belum terkirim", async () => {
    await pushOutbox(ctx, accept);
    await openShift(ctx, cashier.id, 0);
    await sell(3);
    const voided = await sell(2);
    await voidSale(ctx, voided, owner.id, "Salah");
    // Server belum tahu penjualan tadi, dan owner menambah 5 dari web.
    const server = item({ id: kopi, sku: "899", name: "Kopi Baru", price: 6000, cost: 3000, stock: 15 });
    await applyCatalog(ctx, { version: "v1", items: [server] });
    expect(await getProduct(ctx, kopi)).toMatchObject({ name: "Kopi Baru", price: 6000, stock: 12 });

    await saveProduct(ctx, owner.id, { ...server, id: kopi, sku: "899", name: "Kopi HP" });
    await applyCatalog(ctx, { version: "v2", items: [server] });
    expect((await getProduct(ctx, kopi))?.name).toBe("Kopi HP");
  });
  it("SKU yang bertukar atau dobel tidak membuat sync macet", async () => {
    await pushOutbox(ctx, accept);
    const a = item({ sku: "A" });
    const b = item({ sku: "B" });
    await applyCatalog(ctx, { version: "v1", items: [a, b] });
    await applyCatalog(ctx, {
      version: "v2",
      items: [
        { ...a, sku: "B" },
        { ...b, sku: "A" },
      ],
    });
    expect((await getProduct(ctx, a.id))?.sku).toBe("B");
    await applyCatalog(ctx, { version: "v3", items: [{ ...a, sku: "899" }, b] });
    expect((await getProduct(ctx, a.id))?.sku).toBeNull();
    expect((await getProduct(ctx, kopi))?.sku).toBe("899");
  });
  it("kalau ada yang ditolak server, katalog diminta ulang", async () => {
    await applyCatalog(ctx, { version: "v1", items: [] });
    await pushOutbox(ctx, async (events) => ({
      results: events.map((e) => ({ id: e.id, status: "REJECTED", reason: "x" })),
    }));
    expect(await getSetting(ctx, "catalogVersion")).toBe("");
  });
});

it("keluar dari warung ditolak selama ada data yang cuma ada di HP, lalu HP benar-benar kosong", async () => {
  const leave = (discardUnsent = false) => wipeStore(ctx, { discardUnsent });
  await openShift(ctx, cashier.id, 0);
  await voidSale(ctx, await sell(1), owner.id, "Salah");
  await sell(1);
  await moveCash(ctx, cashier.id, "IN", 1000, "Receh");
  await expect(leave()).rejects.toThrow("Tutup shift dulu");
  await closeShift(ctx, cashier.id, 6000, "");
  await expect(leave()).rejects.toThrow("belum terkirim");
  expect(await listProducts(ctx)).toHaveLength(1);

  await pushOutbox(ctx, async (events) => ({
    results: events.map((e) => ({ id: e.id, status: "ACCEPTED" })),
  }));
  await leave();
  expect(await listProducts(ctx, "", true)).toHaveLength(0);
  expect(await listUsers(ctx)).toHaveLength(0);
  expect(await getSetting(ctx, "remoteStoreId")).toBeNull();
  await leave(true);
});

it("migrasi aman dijalankan ulang", async () => {
  await migrate(ctx);
  expect(await listUsers(ctx)).toHaveLength(2);
});
