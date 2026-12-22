import type { Ctx } from "./context";

/** Satu elemen = satu versi skema. Jangan ubah versi yang sudah dirilis, tambah elemen baru. */
const MIGRATIONS: Array<Array<string>> = [
  [
    `CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE users (
      id TEXT PRIMARY KEY, name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('OWNER','ADMIN','CASHIER')),
      pin_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1)`,
    `CREATE TABLE products (
      id TEXT PRIMARY KEY, sku TEXT UNIQUE, name TEXT NOT NULL,
      price INTEGER NOT NULL CHECK (price >= 0), cost INTEGER NOT NULL CHECK (cost >= 0),
      stock INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1)`,
    `CREATE TABLE shifts (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), opened_at TEXT NOT NULL,
      opening_cash INTEGER NOT NULL, closed_at TEXT, expected_cash INTEGER, counted_cash INTEGER,
      note TEXT NOT NULL DEFAULT '')`,
    `CREATE UNIQUE INDEX one_open_shift ON shifts ((closed_at IS NULL)) WHERE closed_at IS NULL`,
    `CREATE TABLE cash_movements (
      id TEXT PRIMARY KEY, shift_id TEXT NOT NULL REFERENCES shifts(id),
      type TEXT NOT NULL CHECK (type IN ('IN','OUT')), amount INTEGER NOT NULL CHECK (amount > 0),
      note TEXT NOT NULL, created_at TEXT NOT NULL)`,
    `CREATE TABLE sales (
      id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, shift_id TEXT NOT NULL REFERENCES shifts(id),
      user_id TEXT NOT NULL REFERENCES users(id), status TEXT NOT NULL CHECK (status IN ('PAID','VOID')),
      subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, total INTEGER NOT NULL,
      paid INTEGER NOT NULL, change INTEGER NOT NULL, created_at TEXT NOT NULL,
      void_reason TEXT, voided_by TEXT REFERENCES users(id), voided_at TEXT)`,
    `CREATE INDEX sales_by_time ON sales (created_at)`,
    `CREATE TABLE sale_items (
      id TEXT PRIMARY KEY, sale_id TEXT NOT NULL REFERENCES sales(id),
      product_id TEXT NOT NULL REFERENCES products(id), name TEXT NOT NULL,
      price INTEGER NOT NULL, cost INTEGER NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0))`,
    `CREATE INDEX sale_items_by_sale ON sale_items (sale_id)`,
    `CREATE TABLE stock_movements (
      id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id),
      type TEXT NOT NULL CHECK (type IN ('INITIAL','PURCHASE','ADJUSTMENT','SALE','VOID')),
      qty INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)`,
    `CREATE TABLE outbox (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, type TEXT NOT NULL,
      payload TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING','SENT','REJECTED')), error TEXT)`,
    `CREATE INDEX outbox_pending ON outbox (status, seq)`,
  ],
  // Akun pindah ke server. Pengguna lama cuma disimpan sebagai nama di transaksi lama,
  // dan HP harus login ke warungnya sekali lagi.
  [
    `ALTER TABLE users ADD COLUMN username TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN pin_version INTEGER NOT NULL DEFAULT 0`,
    `UPDATE users SET active = 0, pin_hash = ''`,
    `DELETE FROM settings WHERE key = 'storeName'`,
  ],
  // Isi fotonya ada di server. HP cuma mencatat ID-nya.
  [`ALTER TABLE products ADD COLUMN image_id TEXT`],
];

export async function migrate(ctx: Ctx): Promise<void> {
  const row = await ctx.db.first<{ user_version: number }>("PRAGMA user_version");
  for (let v = row?.user_version ?? 0; v < MIGRATIONS.length; v++) {
    await ctx.tx(async (db) => {
      for (const statement of MIGRATIONS[v]!) await db.run(statement);
      await db.run(`PRAGMA user_version = ${v + 1}`);
    });
  }
}
