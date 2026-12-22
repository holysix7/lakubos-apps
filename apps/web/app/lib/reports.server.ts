import { and, count, desc, eq, gte, lt, max, sql } from "drizzle-orm";
import type { Store } from "./auth.server";
import type { Db } from "./db.server";
import { products, saleItems, sales, shifts, stockMovements } from "./schema.server";

/** Tanggal lokal toko, format YYYY-MM-DD. */
export function storeToday(store: Store, now = Date.now()): string {
  return new Date(now + store.utcOffsetMinutes * 60_000).toISOString().slice(0, 10);
}

export function parseDay(value: string | null, fallback: string): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value) ? value : fallback;
}

function onDay(store: Store, day: string) {
  const start = Date.parse(`${day}T00:00:00Z`) - store.utcOffsetMinutes * 60_000;
  return and(
    eq(sales.storeId, store.id),
    gte(sales.createdAt, new Date(start).toISOString()),
    lt(sales.createdAt, new Date(start + 86_400_000).toISOString()),
  );
}

/** Hasil SUM di Postgres datang sebagai teks, jadi diubah ke angka di sini. */
const total = (value: unknown) => sql<number>`COALESCE(SUM(${value}), 0)`.mapWith(Number);

export async function dailySummary(db: Db, store: Store, day: string) {
  const paid = and(onDay(store, day), eq(sales.status, "PAID"));
  const ofSale = and(eq(sales.storeId, saleItems.storeId), eq(sales.id, saleItems.saleId));
  const qty = total(saleItems.qty);
  const name = max(saleItems.name);
  const [[totals], [sold], top] = await Promise.all([
    db
      .select({ transactions: count(), revenue: total(sales.total) })
      .from(sales)
      .where(paid),
    db
      .select({ cost: total(sql`${saleItems.cost} * ${saleItems.qty}`), items: qty })
      .from(saleItems)
      .innerJoin(sales, ofSale)
      .where(paid),
    db
      .select({ id: saleItems.productId, name: sql<string>`${name}`, qty })
      .from(saleItems)
      .innerJoin(sales, ofSale)
      .where(paid)
      .groupBy(saleItems.productId)
      .orderBy(desc(qty), name)
      .limit(5),
  ]);
  const { transactions, revenue } = totals!;
  const { cost, items } = sold!;
  return { transactions, revenue, items, grossProfit: revenue - cost, top };
}

export function listSales(db: Db, store: Store, day: string) {
  return db
    .select({
      id: sales.id,
      number: sales.number,
      cashierName: sales.cashierName,
      status: sales.status,
      subtotal: sales.subtotal,
      discount: sales.discount,
      total: sales.total,
      createdAt: sales.createdAt,
      voidReason: sales.voidReason,
    })
    .from(sales)
    .where(onDay(store, day))
    .orderBy(desc(sales.createdAt));
}
export type SaleRow = Awaited<ReturnType<typeof listSales>>[number];

export function listProducts(db: Db, storeId: string) {
  return db
    .select({
      id: products.id,
      sku: products.sku,
      name: products.name,
      price: products.price,
      cost: products.cost,
      active: products.active,
      stock: total(stockMovements.qty),
    })
    .from(products)
    .leftJoin(
      stockMovements,
      and(eq(stockMovements.storeId, products.storeId), eq(stockMovements.productId, products.id)),
    )
    .where(eq(products.storeId, storeId))
    .groupBy(products.storeId, products.id)
    .orderBy(desc(products.active), products.name);
}
export type ProductRow = Awaited<ReturnType<typeof listProducts>>[number];

export function listShifts(db: Db, storeId: string) {
  return db
    .select({
      id: shifts.id,
      cashierName: shifts.cashierName,
      openedAt: shifts.openedAt,
      closedAt: shifts.closedAt,
      /** Uang dihitung dikurangi kas seharusnya. null = shift masih buka. */
      difference: sql<number | null>`${shifts.countedCash} - ${shifts.expectedCash}`.mapWith(Number),
      note: shifts.note,
    })
    .from(shifts)
    .where(eq(shifts.storeId, storeId))
    .orderBy(desc(shifts.openedAt))
    .limit(10);
}
export type ShiftRow = Awaited<ReturnType<typeof listShifts>>[number];

/** Nilai yang diawali =, +, -, @ dikasih kutip supaya tidak dijalankan sebagai rumus oleh Excel. */
function csvCell(value: string | number): string {
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function salesCsv(rows: Array<SaleRow>): string {
  const header = ["Nomor", "Waktu (UTC)", "Kasir", "Status", "Subtotal", "Diskon", "Total", "Alasan batal"];
  const body = rows.map((r) => [
    r.number,
    r.createdAt,
    r.cashierName,
    r.status === "PAID" ? "Lunas" : "Batal",
    r.subtotal,
    r.discount,
    r.total,
    r.voidReason ?? "",
  ]);
  return `${[header, ...body].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
