import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  foreignKey,
  index,
  integer,
  pgSchema,
  primaryKey,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Setelah mengubah file ini, jalankan `pnpm db:generate`. Migration yang sudah dirilis jangan diedit.
 * Uang = rupiah bulat. Semua tabel bisnis dikunci per store_id.
 *
 * Tabel dikelompokkan per schema Postgres, tidak ada yang di `public`.
 */

/** Toko, akun web dan HP, serta HP yang boleh mengirim data. */
export const identity = pgSchema("identity");
/** Barang dan mutasi stok. */
export const inventory = pgSchema("inventory");
/** Shift dan transaksi kasir. */
export const pos = pgSchema("pos");
/** Langganan toko ke Lakubos. */
export const billing = pgSchema("billing");
/** Catatan event dari luar (HP dan RevenueCat), supaya tidak diproses dua kali. */
export const integration = pgSchema("integration");

/** timestamptz di Postgres, string ISO UTC di kode. Sama dengan format yang dikirim HP. */
const isoTime = customType<{ data: string; driverData: string }>({
  dataType: () => "timestamp (3) with time zone",
  fromDriver: (value) => new Date(value).toISOString(),
});
const bytes = customType<{ data: Buffer; driverData: Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (value) => Buffer.from(value),
});
/** bigint, karena rupiah gampang lewat batas integer (2,1 miliar). */
const big = () => bigint({ mode: "number" });
const storeId = () =>
  uuid()
    .notNull()
    .references(() => stores.id, { onDelete: "cascade" });

export const stores = identity.table("stores", {
  id: uuid().primaryKey(),
  /** Diketik kasir saat login pertama di HP, misalnya BERKAH2718. */
  code: text().notNull().unique(),
  name: text().notNull(),
  utcOffsetMinutes: integer().notNull().default(420),
  createdAt: isoTime().notNull(),
});

export const owners = identity.table(
  "owners",
  {
    id: uuid().primaryKey(),
    storeId: storeId(),
    email: text().notNull().unique(),
    passwordHash: text().notNull(),
    createdAt: isoTime().notNull(),
  },
  (t) => [index().on(t.storeId)],
);

/** Akun untuk app kasir. Terpisah dari `owners`, yang dipakai login ke web. */
export const staff = identity.table(
  "staff",
  {
    id: uuid().primaryKey(),
    storeId: storeId(),
    username: text().notNull(),
    name: text().notNull(),
    role: text({ enum: ["OWNER", "ADMIN", "CASHIER"] }).notNull(),
    /** Kosong = belum punya PIN, jadi belum bisa login. */
    pinHash: text().notNull(),
    pinVersion: integer().notNull().default(1),
    mustChangePin: boolean().notNull(),
    active: boolean().notNull().default(true),
    createdAt: isoTime().notNull(),
  },
  (t) => [
    unique().on(t.storeId, t.username),
    check("staff_role_check", sql`${t.role} IN ('OWNER', 'ADMIN', 'CASHIER')`),
  ],
);

export const devices = identity.table(
  "devices",
  {
    id: uuid().primaryKey(),
    storeId: storeId(),
    name: text().notNull(),
    tokenHash: text().notNull().unique(),
    createdAt: isoTime().notNull(),
    lastSeenAt: isoTime(),
  },
  (t) => [index().on(t.storeId)],
);

/** Waktu di sini epoch ms, mengikuti webhook RevenueCat. */
export const subscriptions = billing.table("subscriptions", {
  storeId: storeId().primaryKey(),
  plan: text({ enum: ["FREE", "PRO"] }).notNull(),
  expiresAtMs: big(),
  lastEventAtMs: big().notNull(),
});

export const webhookEvents = integration.table("webhook_events", {
  id: text().primaryKey(),
  type: text().notNull(),
  receivedAt: isoTime().notNull(),
});

export const syncEvents = integration.table(
  "sync_events",
  {
    storeId: storeId(),
    id: uuid().notNull(),
    type: text().notNull(),
    // Tanpa foreign key: riwayat tetap ada walau HP-nya sudah diputus.
    deviceId: uuid().notNull(),
    receivedAt: isoTime().notNull(),
  },
  (t) => [primaryKey({ columns: [t.storeId, t.id] })],
);

export const products = inventory.table(
  "products",
  {
    storeId: storeId(),
    id: uuid().notNull(),
    sku: text(),
    name: text().notNull(),
    price: big().notNull(),
    cost: big().notNull(),
    active: boolean().notNull(),
  },
  (t) => [primaryKey({ columns: [t.storeId, t.id] })],
);

/** Dipisah dari `products` supaya daftar produk tidak ikut memuat isi gambarnya. */
export const productImages = inventory.table(
  "product_images",
  {
    storeId: uuid().notNull(),
    productId: uuid().notNull(),
    /** Berganti tiap foto diganti, jadi HP dan browser boleh menyimpan gambarnya selamanya. */
    id: uuid().notNull().unique(),
    /** WebP hasil kompres server, bukan file asli dari pengguna. */
    data: bytes().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.storeId, t.productId] }),
    foreignKey({
      columns: [t.storeId, t.productId],
      foreignColumns: [products.storeId, products.id],
    }).onDelete("cascade"),
  ],
);

export const shifts = pos.table(
  "shifts",
  {
    storeId: storeId(),
    id: uuid().notNull(),
    cashierName: text().notNull(),
    openingCash: big().notNull(),
    openedAt: isoTime().notNull(),
    expectedCash: big(),
    countedCash: big(),
    note: text(),
    closedAt: isoTime(),
  },
  (t) => [primaryKey({ columns: [t.storeId, t.id] }), index().on(t.storeId, t.openedAt)],
);

// shift_id dan product_id sengaja tanpa foreign key. HP bisa mengirim transaksi
// yang shift atau produknya ditolak, dan uangnya tetap harus tercatat.
export const sales = pos.table(
  "sales",
  {
    storeId: storeId(),
    id: uuid().notNull(),
    number: text().notNull(),
    shiftId: uuid().notNull(),
    cashierName: text().notNull(),
    status: text({ enum: ["PAID", "VOID"] }).notNull(),
    subtotal: big().notNull(),
    discount: big().notNull(),
    total: big().notNull(),
    paid: big().notNull(),
    createdAt: isoTime().notNull(),
    voidReason: text(),
    voidedBy: text(),
    voidedAt: isoTime(),
  },
  (t) => [
    primaryKey({ columns: [t.storeId, t.id] }),
    index().on(t.storeId, t.createdAt),
    check("sales_status_check", sql`${t.status} IN ('PAID', 'VOID')`),
  ],
);

export const saleItems = pos.table(
  "sale_items",
  {
    storeId: uuid().notNull(),
    id: uuid().notNull(),
    saleId: uuid().notNull(),
    productId: uuid().notNull(),
    name: text().notNull(),
    price: big().notNull(),
    cost: big().notNull(),
    qty: big().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.storeId, t.id] }),
    foreignKey({ columns: [t.storeId, t.saleId], foreignColumns: [sales.storeId, sales.id] }).onDelete(
      "cascade",
    ),
    index().on(t.storeId, t.saleId),
  ],
);

export const stockMovements = inventory.table(
  "stock_movements",
  {
    storeId: storeId(),
    /** Dari HP berupa UUID. Buatan server: "sale:<id item>" atau "void:<id item>". */
    id: text().notNull(),
    productId: uuid().notNull(),
    type: text({ enum: ["INITIAL", "PURCHASE", "ADJUSTMENT", "SALE", "VOID"] }).notNull(),
    qty: big().notNull(),
    note: text().notNull().default(""),
    createdAt: isoTime().notNull(),
  },
  (t) => [primaryKey({ columns: [t.storeId, t.id] }), index().on(t.storeId, t.productId)],
);
