import { randomUUID } from "node:crypto";
import { PLAN_LIMITS } from "@lakubos/core";
import type { CatalogPage } from "@lakubos/schema";
import { and, count, eq, gt, ne, sql } from "drizzle-orm";
import type { Db } from "./db.server";
import { selectProducts } from "./reports.server";
import { products, stockMovements, stores } from "./schema.server";
import { getEntitlement } from "./subscription.server";

/** Pesannya aman ditampilkan ke owner. */
export class ProductError extends Error {}

export interface ProductInput {
  name: string;
  sku: string | null;
  price: number;
  cost: number;
  active: boolean;
}

const CATALOG_PAGE = 200;

/** Berubah kalau ada data, foto, atau stok produk yang berubah. Dihitung di Postgres supaya isinya tidak dimuat ke sini. */
export async function getCatalogVersion(db: Db, storeId: string): Promise<string> {
  const list = selectProducts(db).where(eq(products.storeId, storeId)).as("list");
  const [row] = await db
    .select({ version: sql<string | null>`md5(string_agg(md5(list::text), '' ORDER BY md5(list::text)))` })
    .from(list);
  return row?.version ?? "kosong";
}

export async function getCatalogPage(db: Db, storeId: string, after: string | null): Promise<CatalogPage> {
  const items = await selectProducts(db)
    .where(and(eq(products.storeId, storeId), after ? gt(products.id, after) : undefined))
    .orderBy(products.id)
    .limit(CATALOG_PAGE);
  return { items, next: items.length === CATALOG_PAGE ? items.at(-1)!.id : null };
}

export async function getProduct(db: Db, storeId: string, id: string) {
  const [product] = await selectProducts(db).where(and(eq(products.storeId, storeId), eq(products.id, id)));
  return product ?? null;
}

/** `id` null = produk baru. `initialStock` cuma dipakai untuk produk baru. */
export async function saveProduct(
  db: Db,
  storeId: string,
  id: string | null,
  input: ProductInput,
  initialStock = 0,
): Promise<string> {
  const productId = id ?? randomUUID();
  const own = and(eq(products.storeId, storeId), eq(products.id, productId));
  await db.transaction(async (tx) => {
    // Baris toko dikunci, jadi dua permintaan bersamaan tidak bisa melewati batas paket atau memakai SKU yang sama.
    await tx.select({ id: stores.id }).from(stores).where(eq(stores.id, storeId)).for("update");
    const [old] = await tx.select().from(products).where(own);
    if (id && !old) throw new ProductError("Produk tidak ditemukan");

    if (input.active && !old?.active) {
      const { maxProducts } = PLAN_LIMITS[(await getEntitlement(tx, storeId)).plan];
      const [row] = await tx
        .select({ n: count() })
        .from(products)
        .where(and(eq(products.storeId, storeId), eq(products.active, true)));
      if (row!.n >= maxProducts) throw new ProductError(`Paket Free cuma bisa ${maxProducts} produk aktif`);
    }
    if (input.sku) {
      const [taken] = await tx
        .select({ name: products.name })
        .from(products)
        .where(and(eq(products.storeId, storeId), eq(products.sku, input.sku), ne(products.id, productId)));
      if (taken) throw new ProductError(`SKU atau barcode ini sudah dipakai ${taken.name}`);
    }

    if (old) await tx.update(products).set(input).where(own);
    else await tx.insert(products).values({ storeId, id: productId, ...input });
    if (!old && initialStock > 0) {
      await tx
        .insert(stockMovements)
        .values(movement(storeId, productId, "INITIAL", initialStock, "Stok awal"));
    }
  });
  return productId;
}

/** Selalu berupa tambah atau kurang, bukan menimpa angka, supaya penjualan di HP yang belum terkirim tidak hilang. */
export async function changeStock(db: Db, storeId: string, productId: string, qty: number, note: string) {
  if (!(await getProduct(db, storeId, productId))) throw new ProductError("Produk tidak ditemukan");
  const type = qty > 0 ? "PURCHASE" : "ADJUSTMENT";
  await db
    .insert(stockMovements)
    .values(movement(storeId, productId, type, qty, note || (qty > 0 ? "Barang masuk" : "Stok dikurangi")));
}

function movement(
  storeId: string,
  productId: string,
  type: "INITIAL" | "PURCHASE" | "ADJUSTMENT",
  qty: number,
  note: string,
): typeof stockMovements.$inferInsert {
  return { storeId, id: randomUUID(), productId, type, qty, note, createdAt: new Date().toISOString() };
}
