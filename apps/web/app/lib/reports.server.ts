import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  lt,
  max,
  or,
  type SQL,
  type SQLWrapper,
  sql,
} from "drizzle-orm";
import type { Store } from "./auth.server";
import { daysBetween } from "./day-range";
import type { Db } from "./db.server";
import { type ListParams, PAGE_SIZE, pageInfo } from "./list-params";
import { productImages, products, saleItems, sales, shifts, stockMovements } from "./schema.server";

/** Tanggal lokal toko, format YYYY-MM-DD. */
export function storeToday(store: Store, now = Date.now()): string {
  return new Date(now + store.utcOffsetMinutes * 60_000).toISOString().slice(0, 10);
}

export function parseDay(value: string | null, fallback: string): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value) ? value : fallback;
}

function inRange(store: Store, from: string, to: string) {
  const at = (day: string) => Date.parse(`${day}T00:00:00Z`) - store.utcOffsetMinutes * 60_000;
  return and(
    eq(sales.storeId, store.id),
    gte(sales.createdAt, new Date(at(from)).toISOString()),
    lt(sales.createdAt, new Date(at(to) + 86_400_000).toISOString()),
  );
}

const onDay = (store: Store, day: string) => inRange(store, day, day);

/** Hasil SUM di Postgres datang sebagai teks, jadi diubah ke angka di sini. */
const total = (value: unknown) => sql<number>`COALESCE(SUM(${value}), 0)`.mapWith(Number);

const ofSale = and(eq(sales.storeId, saleItems.storeId), eq(sales.id, saleItems.saleId));

/** Tanpa `to`, yang dihitung cuma satu hari. */
export async function salesSummary(db: Db, store: Store, from: string, to = from) {
  const paid = and(inRange(store, from, to), eq(sales.status, "PAID"));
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

/** Satu baris per tanggal lokal toko, termasuk tanggal yang tidak ada penjualannya. */
export async function salesTrend(db: Db, store: Store, from: string, to: string) {
  const paid = and(inRange(store, from, to), eq(sales.status, "PAID"));
  const day = sql<string>`to_char((${sales.createdAt} + make_interval(mins => ${store.utcOffsetMinutes}::int)) AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;
  const [totals, costs] = await Promise.all([
    db
      .select({ day, transactions: count(), revenue: total(sales.total) })
      .from(sales)
      .where(paid)
      .groupBy(sql`1`),
    db
      .select({ day, cost: total(sql`${saleItems.cost} * ${saleItems.qty}`) })
      .from(saleItems)
      .innerJoin(sales, ofSale)
      .where(paid)
      .groupBy(sql`1`),
  ]);
  const totalOf = new Map(totals.map((row) => [row.day, row]));
  const costOf = new Map(costs.map((row) => [row.day, row.cost]));
  return daysBetween(from, to).map((date) => {
    const { transactions, revenue } = totalOf.get(date) ?? { transactions: 0, revenue: 0 };
    return { day: date, transactions, revenue, grossProfit: revenue - (costOf.get(date) ?? 0) };
  });
}
export type TrendDay = Awaited<ReturnType<typeof salesTrend>>[number];

const salesOfDay = (db: Db, store: Store, day: string) =>
  db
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
    .$dynamic();
export type SaleRow = Awaited<ReturnType<typeof salesOfDay>>[number];

/** Semua transaksi sehari, untuk export. */
export const listSales = (db: Db, store: Store, day: string) =>
  salesOfDay(db, store, day).orderBy(desc(sales.createdAt));

const SALE_SORT = {
  number: sales.number,
  createdAt: sales.createdAt,
  cashierName: sales.cashierName,
  status: sales.status,
  total: sales.total,
};
export const SALE_SORTABLE = Object.keys(SALE_SORT);

export async function pageOfSales(db: Db, store: Store, day: string, params: ListParams) {
  const [row] = await db.select({ n: count() }).from(sales).where(onDay(store, day));
  const info = pageInfo(params.page, row!.n);
  const rows = await salesOfDay(db, store, day)
    .orderBy(...order(SALE_SORT, params, [desc(sales.createdAt)]), sales.id)
    .limit(PAGE_SIZE)
    .offset((info.page - 1) * PAGE_SIZE);
  return { rows, info };
}

function order(columns: Record<string, SQLWrapper>, { sort, desc: down }: ListParams, fallback: Array<SQL>) {
  const column = sort ? columns[sort] : undefined;
  if (!column) return fallback;
  return [down ? sql`${column} DESC NULLS LAST` : sql`${column} ASC NULLS LAST`];
}

/** Dihitung per produk, jadi yang dijumlahkan cuma mutasi produk di halaman yang diminta. */
const stock = sql<number>`(
  SELECT COALESCE(SUM(m.qty), 0) FROM ${stockMovements} m
  WHERE m.store_id = ${products.storeId} AND m.product_id = ${products.id}
)`.mapWith(Number);

export const selectProducts = (db: Db) =>
  db
    .select({
      id: products.id,
      sku: products.sku,
      name: products.name,
      price: products.price,
      cost: products.cost,
      active: products.active,
      stock,
      /** null = belum ada foto. */
      imageId: productImages.id,
    })
    .from(products)
    .leftJoin(
      productImages,
      and(eq(productImages.storeId, products.storeId), eq(productImages.productId, products.id)),
    )
    .$dynamic();
export type ProductRow = Awaited<ReturnType<typeof selectProducts>>[number];

const PRODUCT_SORT = {
  name: products.name,
  sku: products.sku,
  cost: products.cost,
  price: products.price,
  stock,
};
export const PRODUCT_SORTABLE = Object.keys(PRODUCT_SORT);

export async function pageOfProducts(db: Db, storeId: string, search: string, params: ListParams) {
  const term = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const match = search ? or(ilike(products.name, term), ilike(products.sku, term)) : undefined;
  const where = and(eq(products.storeId, storeId), match);
  const [row] = await db.select({ n: count() }).from(products).where(where);
  const info = pageInfo(params.page, row!.n);
  const rows = await selectProducts(db)
    .where(where)
    .orderBy(...order(PRODUCT_SORT, params, [desc(products.active), asc(products.name)]), products.id)
    .limit(PAGE_SIZE)
    .offset((info.page - 1) * PAGE_SIZE);
  return { rows, info };
}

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
