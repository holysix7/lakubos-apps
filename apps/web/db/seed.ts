import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import type { SyncEvent, SyncEventInput } from "@lakubos/schema";
import { eq, inArray } from "drizzle-orm";
import { registerOwner } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { owners, stores } from "~/lib/schema.server";
import { addStaff, changeStaffPin } from "~/lib/staff.server";
import { applyRevenueCatEvent } from "~/lib/subscription.server";
import { applyEvents } from "~/lib/sync.server";

/**
 * Isi toko contoh buat development. Aman dijalankan berulang: toko contoh lama dihapus lalu dibuat lagi,
 * toko lain tidak disentuh. Datanya masuk lewat fungsi yang sama dengan sync dari HP.
 */
if (existsSync(".env")) process.loadEnvFile(".env");
const host = new URL(process.env.DATABASE_URL ?? "").hostname;
if (!["localhost", "127.0.0.1", "[::1]"].includes(host) || process.env.NODE_ENV === "production") {
  throw new Error("Seeder cuma boleh dijalankan ke database lokal, karena password-nya ada di kode");
}

const PASSWORD = "warung-demo";
const OWNER_PIN = "123456";
const CASHIER_PIN = "222222";
const DAYS = 7;
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const OPENING_CASH = 100_000;

interface DemoStore {
  storeName: string;
  email: string;
  utcOffsetMinutes: number;
  pro: boolean;
  cashier: string;
  /** [nama, harga jual, harga modal, stok awal] */
  products: Array<[string, number, number, number]>;
}

const DEMO_STORES: Array<DemoStore> = [
  {
    storeName: "Warung Berkah",
    email: "pro@lakubos.test",
    utcOffsetMinutes: 420,
    pro: true,
    cashier: "Siti",
    products: [
      ["Beras 5 kg", 78_000, 71_000, 40],
      ["Minyak Goreng 1 L", 19_000, 17_000, 60],
      ["Gula Pasir 1 kg", 18_000, 16_200, 50],
      ["Telur 1 kg", 29_000, 26_500, 45],
      ["Mi Instan Goreng", 3_500, 2_900, 200],
      ["Kopi Sachet", 2_000, 1_500, 250],
      ["Air Mineral 600 ml", 4_000, 2_700, 150],
      ["Sabun Mandi", 5_000, 3_900, 25],
    ],
  },
  {
    storeName: "Toko Maju",
    email: "free@lakubos.test",
    utcOffsetMinutes: 480,
    pro: false,
    cashier: "Made",
    products: [
      ["Pulpen", 3_000, 1_800, 120],
      ["Buku Tulis", 5_000, 3_600, 150],
      ["Penghapus", 2_500, 1_400, 80],
      ["Map Plastik", 4_000, 2_600, 90],
    ],
  },
];

function demoEvents(demo: DemoStore, now: number): Array<SyncEvent> {
  const events: Array<SyncEvent> = [];
  const add = (event: SyncEventInput) => events.push({ id: randomUUID(), ...event } as SyncEvent);
  const iso = (ms: number) => new Date(ms).toISOString();
  const offset = demo.utcOffsetMinutes * 60_000;
  const today = Math.floor((now + offset) / DAY_MS) * DAY_MS - offset;

  const items = demo.products.map(([name, price, cost, stock], i) => {
    const id = randomUUID();
    const sku = String(8_990_000_000_001 + i);
    add({ type: "PRODUCT_SAVED", payload: { id, sku, name, price, cost, active: true } });
    add({
      type: "STOCK_MOVED",
      payload: {
        id: randomUUID(),
        productId: id,
        type: "INITIAL",
        qty: stock,
        note: "Stok awal",
        createdAt: iso(today - DAYS * DAY_MS),
      },
    });
    return { productId: id, name, price, cost };
  });

  for (let ago = DAYS - 1; ago >= 0; ago--) {
    const midnight = today - ago * DAY_MS;
    // Hari ini dibagi dari tengah malam sampai sekarang, supaya tidak ada transaksi di masa depan.
    const open = ago === 0 ? midnight : midnight + 7 * HOUR_MS;
    const close = ago === 0 ? now : midnight + 20 * HOUR_MS;
    const shiftId = randomUUID();
    add({
      type: "SHIFT_OPENED",
      payload: { id: shiftId, cashierName: demo.cashier, openingCash: OPENING_CASH, openedAt: iso(open) },
    });

    const count = 5 + ((ago * 3) % 4);
    let cash = OPENING_CASH;
    for (let n = 0; n < count; n++) {
      const at = open + ((close - open) * (n + 1)) / (count + 1);
      const lines = [items[(n + ago) % items.length]!, items[(n * 2 + ago + 1) % items.length]!]
        .filter((item, i, all) => all.indexOf(item) === i)
        .map((item, i) => ({ id: randomUUID(), ...item, qty: 1 + ((n + i) % 3) }));
      const total = lines.reduce((sum, line) => sum + line.price * line.qty, 0);
      const saleId = randomUUID();
      const day = iso(midnight + offset)
        .slice(0, 10)
        .replaceAll("-", "");
      add({
        type: "SALE_CREATED",
        payload: {
          id: saleId,
          number: `${day}-${String(n + 1).padStart(4, "0")}`,
          shiftId,
          cashierName: demo.cashier,
          discount: 0,
          total,
          paid: Math.ceil(total / 50_000) * 50_000,
          createdAt: iso(at),
          items: lines,
        },
      });
      if (n === 1 && ago % 3 === 0) {
        add({
          type: "SALE_VOIDED",
          payload: { saleId, reason: "Salah input", approvedBy: "Owner", voidedAt: iso(at + 1000) },
        });
      } else {
        cash += total;
      }
    }

    // Shift hari ini dibiarkan buka.
    if (ago === 0) continue;
    const short = ago === 2 ? 2_000 : 0;
    add({
      type: "SHIFT_CLOSED",
      payload: {
        shiftId,
        expectedCash: cash,
        countedCash: cash - short,
        note: short ? "Salah kasih kembalian" : "",
        closedAt: iso(close),
      },
    });
  }
  return events;
}

const db = getDb();
const now = Date.now();
const emails = DEMO_STORES.map((demo) => demo.email);
await db
  .delete(stores)
  .where(
    inArray(stores.id, db.select({ id: owners.storeId }).from(owners).where(inArray(owners.email, emails))),
  );

for (const demo of DEMO_STORES) {
  const ownerId = await registerOwner(db, {
    ...demo,
    ownerName: "Owner Demo",
    password: PASSWORD,
    pin: OWNER_PIN,
  });
  const [store] = await db
    .select({ id: stores.id, code: stores.code })
    .from(owners)
    .innerJoin(stores, eq(stores.id, owners.storeId))
    .where(eq(owners.id, ownerId!));
  const { id: storeId, code } = store!;
  const username = demo.cashier.toLowerCase();
  const cashier = await addStaff(db, storeId, { name: demo.cashier, username, role: "CASHIER" });
  await changeStaffPin(db, storeId, cashier.id, cashier.pin, CASHIER_PIN);
  // Tidak ada HP yang didaftarkan, supaya bisa langsung dicoba dari HP mana pun.
  const { results } = await applyEvents(db, { id: randomUUID(), storeId }, demoEvents(demo, now));
  const rejected = results.find((result) => result.status !== "ACCEPTED");
  if (rejected) throw new Error(`Data contoh ditolak: ${rejected.reason}`);
  if (demo.pro) {
    await applyRevenueCatEvent(db, {
      id: randomUUID(),
      type: "INITIAL_PURCHASE",
      event_timestamp_ms: now,
      app_user_id: storeId,
      entitlement_ids: ["pro"],
      expiration_at_ms: now + 365 * DAY_MS,
    });
  }
  console.log(
    `${demo.storeName} (${demo.pro ? "Pro" : "Free"}): ${demo.email}, kode ${code}, kasir ${username}`,
  );
}
console.log("Seeder selesai. Password dan PIN ada di db/seed.ts.");
process.exit(0);
