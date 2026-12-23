import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import sharp, { type SharpOptions } from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loginOwner, registerOwner, type Store } from "~/lib/auth.server";
import { compactNumber, niceTicks } from "~/lib/chart-scale";
import { dayText, parseRange } from "~/lib/day-range";
import type { Db } from "~/lib/db.server";
import { compressImage, ImageError, imageResponse, readLimited, setProductImage } from "~/lib/images.server";
import { parseListParams } from "~/lib/list-params";
import {
  changeStock,
  getCatalogPage,
  getCatalogVersion,
  getProduct,
  saveProduct,
} from "~/lib/products.server";
import {
  listSales,
  pageOfProducts,
  pageOfSales,
  parseDay,
  salesCsv,
  salesSummary,
  salesTrend,
} from "~/lib/reports.server";
import { devices, products, stores, webhookEvents } from "~/lib/schema.server";
import {
  addStaff,
  changeStaffPin,
  listStaff,
  loginStaff,
  resetStaffPin,
  setStaffActive,
  verifyStaffPin,
} from "~/lib/staff.server";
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
    ownerName: "Bos",
    email: "A@x.id",
    password: "rahasia-banget",
    pin: "123456",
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
      await registerOwner(db, {
        storeName: "B",
        ownerName: "B",
        email: "a@x.id",
        password: "x",
        pin: "123456",
        utcOffsetMinutes: 420,
      }),
    ).toBeNull();
  });
  it("kunci login setelah 10 kali gagal", async () => {
    for (let i = 0; i < 10; i++) await loginOwner(db, "kunci@x.id", "salah");
    expect(await loginOwner(db, "kunci@x.id", "salah")).toBe("LOCKED");
  });
});

describe("akun kasir", () => {
  const login = (username: string, pin: string, over = {}, token: string | null = null) =>
    loginStaff(
      db,
      {
        storeCode: store.code,
        username,
        pin,
        deviceName: "HP 1",
        knownStoreId: null,
        replaceDevice: false,
        ...over,
      },
      token,
    );
  const addSiti = () => addStaff(db, store.id, { name: "Siti", username: "siti", role: "CASHIER" });

  it("kasir masuk pakai PIN sementara, lalu menggantinya", async () => {
    const { id, pin } = await addSiti();
    const first = await login("siti", pin);
    expect(first).toMatchObject({ staffId: id, mustChangePin: true });
    expect(first.snapshot.staff).toHaveLength(2);
    expect(JSON.stringify(first.snapshot)).not.toMatch(/hash/i);
    const newPin = pin === "222222" ? "333333" : "222222";
    await expect(changeStaffPin(db, store.id, id, pin, pin)).rejects.toMatchObject({ status: 400 });
    expect(await changeStaffPin(db, store.id, id, pin, newPin)).toEqual({ pinVersion: 2 });
    await expect(verifyStaffPin(db, store.id, id, pin)).rejects.toMatchObject({ status: 403 });
    expect(await verifyStaffPin(db, store.id, id, newPin)).toEqual({ mustChangePin: false, pinVersion: 2 });
  });
  it("satu warung satu HP, dan HP lama cuma keluar kalau disetujui", async () => {
    const first = await login("owner", "123456");
    await expect(login("owner", "123456")).rejects.toMatchObject({ status: 409 });
    const again = await login("owner", "123456", {}, first.token); // HP yang sama login ulang
    const moved = await login("owner", "123456", { replaceDevice: true });
    expect(moved.token).not.toBe(again.token);
    const rows = await db.select().from(devices);
    expect(rows).toHaveLength(1);
  });
  it("tolak PIN salah, akun nonaktif, warung lain, dan kunci setelah 10 kali", async () => {
    const { id, pin } = await addSiti();
    await expect(login("siti", "x")).rejects.toMatchObject({ status: 401 });
    await expect(login("owner", "123456", { knownStoreId: randomUUID() })).rejects.toMatchObject({
      status: 409,
    });
    await expect(verifyStaffPin(db, randomUUID(), id, pin)).rejects.toMatchObject({ status: 403 });
    await setStaffActive(db, store.id, id, false);
    await expect(login("siti", pin)).rejects.toMatchObject({ status: 401 });
    for (let i = 0; i < 10; i++) await login("owner", "000000").catch(() => undefined);
    await expect(login("owner", "123456")).rejects.toMatchObject({ status: 429 });
  });
  it("batas kasir paket Free tidak bisa dilewati, termasuk lewat aktifkan lagi", async () => {
    const siti = await addSiti();
    const budi = { name: "Budi", username: "budi", role: "CASHIER" } as const;
    await expect(addStaff(db, store.id, budi)).rejects.toThrow("Paket Free");
    await expect(addStaff(db, store.id, { ...budi, username: "siti", role: "ADMIN" })).rejects.toThrow(
      "sudah dipakai",
    );
    await setStaffActive(db, store.id, siti.id, false);
    const [a, b] = await Promise.allSettled([
      addStaff(db, store.id, budi),
      addStaff(db, store.id, { ...budi, username: "budi2" }),
    ]);
    expect([a.status, b.status].sort()).toEqual(["fulfilled", "rejected"]);
    await expect(setStaffActive(db, store.id, siti.id, true)).rejects.toThrow("Paket Free");
  });
  it("reset PIN dari owner membatalkan PIN lama, dan akun owner tidak bisa diutak-atik dari sini", async () => {
    const { id, pin } = await addSiti();
    const reset = await resetStaffPin(db, store.id, id);
    if (reset.pin !== pin) {
      await expect(verifyStaffPin(db, store.id, id, pin)).rejects.toMatchObject({ status: 403 });
    }
    expect(await verifyStaffPin(db, store.id, id, reset.pin)).toEqual({ mustChangePin: true, pinVersion: 2 });
    const owner = (await listStaff(db, store.id)).find((s) => s.role === "OWNER")!;
    await expect(resetStaffPin(db, store.id, owner.id)).rejects.toThrow("tidak ditemukan");
    await expect(setStaffActive(db, store.id, owner.id, false)).rejects.toThrow("tidak ditemukan");
  });
});

describe("produk dari web", () => {
  const teh = { name: "Teh", sku: "111", price: 4000, cost: 2000, active: true };

  it("tambah, ubah, dan stok digabung dengan penjualan dari HP", async () => {
    const id = await saveProduct(db, store.id, null, teh, 10);
    const version = await getCatalogVersion(db, store.id);
    expect((await getCatalogPage(db, store.id, null)).items).toMatchObject([{ id, name: "Teh", stock: 10 }]);
    expect(await getCatalogVersion(db, store.id)).toBe(version);

    await saveProduct(db, store.id, id, { ...teh, price: 4500 }, 99);
    await changeStock(db, store.id, id, 5, "");
    await changeStock(db, store.id, id, -1, "Pecah");
    const items = [{ id: randomUUID(), productId: id, name: "Teh", price: 4000, cost: 2000, qty: 3 }];
    await applyEvents(db, device, [sale({ items, discount: 0, total: 12000, paid: 12000 })]);
    expect(await getCatalogVersion(db, store.id)).not.toBe(version);
    expect((await getCatalogPage(db, store.id, null)).items).toMatchObject([{ price: 4500, stock: 11 }]);
  });
  it("tolak SKU dobel, produk warung lain, dan lewat batas Free", async () => {
    const id = await saveProduct(db, store.id, null, teh);
    await expect(saveProduct(db, store.id, null, teh)).rejects.toThrow("sudah dipakai Teh");
    await expect(saveProduct(db, randomUUID(), id, teh)).rejects.toThrow("tidak ditemukan");
    await expect(changeStock(db, randomUUID(), id, 1, "")).rejects.toThrow("tidak ditemukan");
    expect(await getProduct(db, randomUUID(), id)).toBeNull();

    const more = Array.from({ length: 99 }, (_, i) => ({
      ...teh,
      storeId: store.id,
      id: randomUUID(),
      sku: null,
      name: `P${i}`,
    }));
    await db.insert(products).values(more);
    await expect(saveProduct(db, store.id, null, { ...teh, sku: null })).rejects.toThrow("Paket Free");
    await saveProduct(db, store.id, id, { ...teh, active: false });
    await saveProduct(db, store.id, null, { ...teh, sku: null });
  });
});

describe("grafik per tanggal", () => {
  it("dikelompokkan menurut tanggal toko, tanpa yang batal, dan hari kosong tetap ada", async () => {
    const wrong = sale({ createdAt: "2026-12-20T05:00:00.000Z" });
    await applyEvents(db, device, [
      // 23.59 dan 00.00 WIB, jadi jatuh di dua tanggal.
      sale({ createdAt: "2026-12-20T16:59:59.000Z" }),
      sale({ createdAt: "2026-12-21T17:00:00.000Z" }),
      sale(),
      wrong,
    ]);
    const voided = {
      id: randomUUID(),
      type: "SALE_VOIDED",
      payload: {
        saleId: wrong.payload.id,
        reason: "x",
        approvedBy: "Bos",
        voidedAt: "2026-12-20T06:00:00.000Z",
      },
    };
    await applyEvents(db, device, [voided]);
    const trend = await salesTrend(db, store, "2026-12-19", "2026-12-22");
    expect(trend).toEqual([
      { day: "2026-12-19", transactions: 0, revenue: 0, grossProfit: 0 },
      { day: "2026-12-20", transactions: 1, revenue: 9500, grossProfit: 3500 },
      { day: "2026-12-21", transactions: 0, revenue: 0, grossProfit: 0 },
      { day: "2026-12-22", transactions: 2, revenue: 19000, grossProfit: 7000 },
    ]);
    expect(await salesSummary(db, store, "2026-12-19", "2026-12-22")).toMatchObject({
      transactions: 3,
      revenue: 28500,
      grossProfit: 10500,
    });
    const other = { ...store, id: randomUUID() };
    expect((await salesTrend(db, other, "2026-12-22", "2026-12-22"))[0]?.revenue).toBe(0);
  });
  it("rentang dari URL dirapikan", () => {
    const parse = (query: string) => parseRange(new URLSearchParams(query), "2026-12-22");
    expect(parse("")).toMatchObject({ from: "2026-12-16", to: "2026-12-22", preset: 7 });
    expect(parse("range=30")).toMatchObject({ from: "2026-11-23", preset: 30 });
    expect(parse("range=9999&from=2026-02-31&to=x")).toMatchObject({ preset: 7 });
    expect(parse("from=2026-12-10&to=2026-12-01")).toMatchObject({ from: "2026-12-01", to: "2026-12-10" });
    expect(parse("from=2027-01-01&to=2027-02-01")).toMatchObject({ from: "2026-12-22", to: "2026-12-22" });
    expect(parse("from=0001-01-01&to=2026-12-22")).toMatchObject({ from: "2026-09-22", clipped: true });
    expect(dayText("2026-12-22")).toBe("Sel, 22 Des 2026");
  });
  it("garis bantu bulat dan selalu memuat nol", () => {
    expect(niceTicks([0, 45_000])).toEqual([0, 20_000, 40_000, 60_000]);
    expect(niceTicks([-3, 5])).toEqual([-4, -2, 0, 2, 4, 6]);
    expect(niceTicks([0])).toEqual([0, 1]);
    expect(niceTicks([1])).toEqual([0, 1]);
    expect([1_500_000, -20_000, 500].map(compactNumber)).toEqual(["1,5 jt", "-20 rb", "500"]);
  });
});

describe("daftar per halaman", () => {
  const list = (page: number, sort: string | null = null, desc = false) => ({ page, sort, desc });

  it("produk: tidak ada yang dobel atau hilang, urut di server, dan bisa dicari", async () => {
    const rows = Array.from({ length: 430 }, (_, i) => ({
      storeId: store.id,
      id: randomUUID(),
      sku: i === 7 ? "50%" : null,
      name: `Barang ${String(i).padStart(3, "0")}`,
      price: 1000 + (i % 3),
      cost: 0,
      active: true,
    }));
    await db.insert(products).values(rows);
    await changeStock(db, store.id, rows[300]!.id, 9, "");

    const seen = new Set<string>();
    for (let page = 1; page <= 22; page++) {
      const result = await pageOfProducts(db, store.id, "", list(page, "price"));
      expect(result.info).toEqual({ page, pages: 22, total: 430 });
      for (const row of result.rows) seen.add(row.id);
    }
    expect(seen.size).toBe(430);
    expect((await pageOfProducts(db, store.id, "", list(1, "stock", true))).rows[0]).toMatchObject({
      name: "Barang 300",
      stock: 9,
    });
    expect((await pageOfProducts(db, store.id, "", list(999))).info.page).toBe(22);
    expect((await pageOfProducts(db, store.id, "%", list(1))).rows).toHaveLength(1);
    expect((await pageOfProducts(db, store.id, "barang 04", list(1))).info.total).toBe(10);

    const downloaded: Array<string> = [];
    let after: string | null = null;
    do {
      const page: Awaited<ReturnType<typeof getCatalogPage>> = await getCatalogPage(db, store.id, after);
      expect(page.items.length).toBeLessThanOrEqual(200);
      downloaded.push(...page.items.map((item) => item.id));
      after = page.next;
    } while (after);
    expect(new Set(downloaded).size).toBe(430);
    expect(downloaded).toHaveLength(430);
  });
  it("transaksi dibagi per 20", async () => {
    await applyEvents(
      db,
      device,
      Array.from({ length: 21 }, () => sale()),
    );
    expect((await pageOfSales(db, store, "2026-12-22", list(1))).rows).toHaveLength(20);
    const last = await pageOfSales(db, store, "2026-12-22", list(2, "total"));
    expect(last.rows).toHaveLength(1);
    expect(last.info).toEqual({ page: 2, pages: 2, total: 21 });
  });
  it("isi URL yang aneh diabaikan", () => {
    const parse = (query: string) => parseListParams(new URLSearchParams(query), ["name"]);
    expect(parse("page=-1&sort=pin_hash")).toEqual(list(1));
    expect(parse("page=1e99&sort=name&dir=desc")).toEqual(list(1, "name", true));
    expect(parse("page=3")).toEqual(list(3));
  });
});

describe("foto produk", () => {
  const picture = (width: number, height: number) =>
    sharp({ create: { width, height, channels: 3, background: "#c33" } });
  const compress = (input: Buffer) => compressImage(store.id, input);

  it("selalu dikecilkan jadi WebP, dan metadata lokasi dibuang", async () => {
    const photo = await picture(3000, 2000)
      .withExif({ IFD0: { Copyright: "RAHASIA" }, IFD3: { GPSLatitude: "6/1 12/1 0/1" } })
      .jpeg()
      .toBuffer();
    expect(photo.includes("RAHASIA")).toBe(true);
    const output = await compress(photo);
    const info = await sharp(output).metadata();
    expect(info).toMatchObject({ format: "webp", width: 512, height: 341 });
    expect(info.exif).toBeUndefined();
    expect(output.includes("RAHASIA")).toBe(false);

    const noise = await sharp({
      create: { width: 1500, height: 1500, channels: 3, noise: { type: "gaussian", mean: 128, sigma: 60 } },
    } as SharpOptions)
      .png()
      .toBuffer();
    expect((await compress(noise)).length).toBeLessThan(150 * 1024);
  });
  it("tolak yang bukan foto dan gambar raksasa", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script/></svg>');
    const gif = await picture(9, 9).gif().toBuffer();
    const huge = await picture(6000, 5000).png().toBuffer();
    expect(huge.length).toBeLessThan(1_000_000);
    const broken = (await picture(900, 900).jpeg().toBuffer()).subarray(0, 700);
    for (const bad of [svg, gif, huge, broken, Buffer.from("halo"), Buffer.alloc(0)]) {
      await expect(compress(bad)).rejects.toThrow(ImageError);
    }
    const request = (size: number) =>
      new Request("http://x/", { method: "POST", body: new Uint8Array(size) });
    await expect(readLimited(request(101), 100)).rejects.toThrow("8 MB");
    expect((await (await readLimited(request(100), 100)).arrayBuffer()).byteLength).toBe(100);
  });
  it("cuma bisa dibuka dan diubah warungnya sendiri", async () => {
    const values = { name: "Teh", sku: null, price: 4000, cost: 2000, active: true };
    const id = await saveProduct(db, store.id, null, values, 5);
    const before = await getCatalogVersion(db, store.id);
    expect((await getProduct(db, store.id, id))?.imageId).toBeNull();
    const data = await compress(await picture(50, 50).png().toBuffer());
    const imageId = (await setProductImage(db, store.id, id, data))!;
    expect(await getCatalogVersion(db, store.id)).not.toBe(before);
    expect(await getProduct(db, store.id, id)).toMatchObject({ imageId, stock: 5 });

    const image = await imageResponse(db, store.id, imageId);
    expect(image.headers.get("Content-Type")).toBe("image/webp");
    expect(image.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(Buffer.from(await image.arrayBuffer()).equals(data)).toBe(true);
    expect((await imageResponse(db, randomUUID(), imageId)).status).toBe(404);
    expect((await imageResponse(db, store.id, "../../etc")).status).toBe(404);
    await expect(setProductImage(db, randomUUID(), id, data)).rejects.toThrow("tidak ditemukan");

    const replaced = await setProductImage(db, store.id, id, data);
    expect(replaced).not.toBe(imageId);
    expect((await imageResponse(db, store.id, imageId)).status).toBe(404);
    await setProductImage(db, store.id, id, null);
    expect((await getProduct(db, store.id, id))?.imageId).toBeNull();
  });
});

describe("sync", () => {
  it("event yang dikirim ulang tidak dihitung dua kali", async () => {
    const e = sale();
    expect((await applyEvents(db, device, [e])).results[0]?.status).toBe("ACCEPTED");
    expect((await applyEvents(db, device, [e])).results[0]?.status).toBe("DUPLICATE");
    // 18.00 UTC = 01.00 WIB hari berikutnya
    expect(await salesSummary(db, store, "2026-12-22")).toMatchObject({
      transactions: 1,
      revenue: 9500,
      grossProfit: 3500,
      items: 2,
    });
    expect((await salesSummary(db, store, "2026-12-21")).transactions).toBe(0);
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
    expect((await salesSummary(db, store, "2026-12-22")).revenue).toBe(big);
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
    expect((await getCatalogPage(db, store.id, null)).items[0]?.stock).toBe(8);
    expect((await applyEvents(db, device, [voided(), voided()])).results.map((r) => r.status)).toEqual([
      "ACCEPTED",
      "REJECTED",
    ]);
    expect((await getCatalogPage(db, store.id, null)).items[0]?.stock).toBe(10);
    expect((await salesSummary(db, store, "2026-12-22")).revenue).toBe(0);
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
