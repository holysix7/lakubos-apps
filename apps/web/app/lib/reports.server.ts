import type { Store } from "./auth.server";
import type { Db } from "./db.server";

/** Tanggal lokal toko, format YYYY-MM-DD. */
export function storeToday(store: Store, now = Date.now()): string {
  return new Date(now + store.utc_offset_minutes * 60_000).toISOString().slice(0, 10);
}

export function parseDay(value: string | null, fallback: string): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value) ? value : fallback;
}

function dayRange(store: Store, day: string): [string, string] {
  const start = Date.parse(`${day}T00:00:00Z`) - store.utc_offset_minutes * 60_000;
  return [new Date(start).toISOString(), new Date(start + 86_400_000).toISOString()];
}

export function dailySummary(db: Db, store: Store, day: string) {
  const range = dayRange(store, day);
  const sales = db
    .prepare(
      `SELECT COUNT(*) AS transactions, COALESCE(SUM(total), 0) AS revenue FROM sales
       WHERE store_id = ? AND created_at >= ? AND created_at < ? AND status = 'PAID'`,
    )
    .get(store.id, ...range) as { transactions: number; revenue: number };
  const { cost, items } = db
    .prepare(
      `SELECT COALESCE(SUM(i.cost * i.qty), 0) AS cost, COALESCE(SUM(i.qty), 0) AS items FROM sale_items i
       JOIN sales s ON s.store_id = i.store_id AND s.id = i.sale_id
       WHERE s.store_id = ? AND s.created_at >= ? AND s.created_at < ? AND s.status = 'PAID'`,
    )
    .get(store.id, ...range) as { cost: number; items: number };
  const top = db
    .prepare(
      `SELECT i.product_id AS id, MAX(i.name) AS name, SUM(i.qty) AS qty FROM sale_items i
       JOIN sales s ON s.store_id = i.store_id AND s.id = i.sale_id
       WHERE s.store_id = ? AND s.created_at >= ? AND s.created_at < ? AND s.status = 'PAID'
       GROUP BY i.product_id ORDER BY qty DESC, name LIMIT 5`,
    )
    .all(store.id, ...range) as { id: string; name: string; qty: number }[];
  return { ...sales, items, grossProfit: sales.revenue - cost, top: top.map((t) => ({ ...t })) };
}

export interface SaleRow {
  id: string;
  number: string;
  cashier_name: string;
  status: "PAID" | "VOID";
  subtotal: number;
  discount: number;
  total: number;
  created_at: string;
  void_reason: string | null;
}

export function listSales(db: Db, store: Store, day: string): SaleRow[] {
  const rows = db
    .prepare(
      `SELECT id, number, cashier_name, status, subtotal, discount, total, created_at, void_reason
       FROM sales WHERE store_id = ? AND created_at >= ? AND created_at < ? ORDER BY created_at DESC`,
    )
    .all(store.id, ...dayRange(store, day)) as unknown as SaleRow[];
  return rows.map((r) => ({ ...r }));
}

export interface ProductRow {
  id: string;
  sku: string | null;
  name: string;
  price: number;
  cost: number;
  active: number;
  stock: number;
}

export function listProducts(db: Db, storeId: string): ProductRow[] {
  const rows = db
    .prepare(
      `SELECT p.id, p.sku, p.name, p.price, p.cost, p.active, COALESCE(SUM(m.qty), 0) AS stock
       FROM products p LEFT JOIN stock_movements m ON m.store_id = p.store_id AND m.product_id = p.id
       WHERE p.store_id = ? GROUP BY p.id ORDER BY p.active DESC, p.name`,
    )
    .all(storeId) as unknown as ProductRow[];
  return rows.map((r) => ({ ...r }));
}

export interface ShiftRow {
  id: string;
  cashier_name: string;
  opened_at: string;
  closed_at: string | null;
  /** Uang dihitung dikurangi kas seharusnya. null = shift masih buka. */
  difference: number | null;
  note: string | null;
}

export function listShifts(db: Db, storeId: string): ShiftRow[] {
  const rows = db
    .prepare(
      `SELECT id, cashier_name, opened_at, closed_at, counted_cash - expected_cash AS difference, note
       FROM shifts WHERE store_id = ? ORDER BY opened_at DESC LIMIT 10`,
    )
    .all(storeId) as unknown as ShiftRow[];
  return rows.map((r) => ({ ...r }));
}

/** Nilai yang diawali =, +, -, @ dikasih kutip supaya tidak dijalankan sebagai rumus oleh Excel. */
function csvCell(value: string | number): string {
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function salesCsv(rows: SaleRow[]): string {
  const header = ["Nomor", "Waktu (UTC)", "Kasir", "Status", "Subtotal", "Diskon", "Total", "Alasan batal"];
  const body = rows.map((r) => [
    r.number,
    r.created_at,
    r.cashier_name,
    r.status === "PAID" ? "Lunas" : "Batal",
    r.subtotal,
    r.discount,
    r.total,
    r.void_reason ?? "",
  ]);
  return `${[header, ...body].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
