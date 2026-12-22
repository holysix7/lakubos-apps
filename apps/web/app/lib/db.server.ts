import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type Db = DatabaseSync;

/**
 * Setiap elemen = satu versi skema. Jangan edit yang sudah dirilis, tambah elemen baru.
 * Uang = rupiah bulat. Waktu = ISO UTC. Semua tabel bisnis dikunci per store_id.
 */
const MIGRATIONS = [
  `
  CREATE TABLE stores (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    utc_offset_minutes INTEGER NOT NULL DEFAULT 420,
    created_at TEXT NOT NULL
  );
  CREATE TABLE owners (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE pairing_codes (
    code_hash TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE devices (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id),
    name TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    last_seen_at TEXT
  );
  CREATE TABLE subscriptions (
    store_id TEXT PRIMARY KEY REFERENCES stores(id),
    plan TEXT NOT NULL,
    expires_at INTEGER,
    last_event_at INTEGER NOT NULL
  );
  CREATE TABLE webhook_events (id TEXT PRIMARY KEY, type TEXT NOT NULL, received_at TEXT NOT NULL);
  CREATE TABLE sync_events (
    store_id TEXT NOT NULL, id TEXT NOT NULL, type TEXT NOT NULL,
    device_id TEXT NOT NULL, received_at TEXT NOT NULL,
    PRIMARY KEY (store_id, id)
  );
  CREATE TABLE products (
    store_id TEXT NOT NULL, id TEXT NOT NULL, sku TEXT, name TEXT NOT NULL,
    price INTEGER NOT NULL, cost INTEGER NOT NULL, active INTEGER NOT NULL,
    PRIMARY KEY (store_id, id)
  );
  CREATE TABLE shifts (
    store_id TEXT NOT NULL, id TEXT NOT NULL, cashier_name TEXT NOT NULL,
    opening_cash INTEGER NOT NULL, opened_at TEXT NOT NULL,
    expected_cash INTEGER, counted_cash INTEGER, note TEXT, closed_at TEXT,
    PRIMARY KEY (store_id, id)
  );
  CREATE TABLE sales (
    store_id TEXT NOT NULL, id TEXT NOT NULL, number TEXT NOT NULL, shift_id TEXT NOT NULL,
    cashier_name TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('PAID','VOID')),
    subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, total INTEGER NOT NULL,
    paid INTEGER NOT NULL, created_at TEXT NOT NULL,
    void_reason TEXT, voided_by TEXT, voided_at TEXT,
    PRIMARY KEY (store_id, id)
  );
  CREATE INDEX sales_by_time ON sales (store_id, created_at);
  CREATE TABLE sale_items (
    store_id TEXT NOT NULL, id TEXT NOT NULL, sale_id TEXT NOT NULL, product_id TEXT NOT NULL,
    name TEXT NOT NULL, price INTEGER NOT NULL, cost INTEGER NOT NULL, qty INTEGER NOT NULL,
    PRIMARY KEY (store_id, id)
  );
  CREATE INDEX sale_items_by_sale ON sale_items (store_id, sale_id);
  CREATE TABLE stock_movements (
    store_id TEXT NOT NULL, id TEXT NOT NULL, product_id TEXT NOT NULL,
    type TEXT NOT NULL, qty INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    PRIMARY KEY (store_id, id)
  );
  CREATE INDEX stock_by_product ON stock_movements (store_id, product_id);
  `,
];

export function openDb(path: string): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  const { user_version } = db.prepare("PRAGMA user_version").get() as { user_version: number };
  for (let v = user_version; v < MIGRATIONS.length; v++) {
    tx(db, () => {
      db.exec(MIGRATIONS[v]!);
      db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }
  return db;
}

export function tx<T>(db: Db, run: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = run();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

let shared: Db | undefined;
export function getDb(): Db {
  shared ??= openDb(process.env.DATABASE_PATH ?? "./data/lakubos.db");
  return shared;
}
