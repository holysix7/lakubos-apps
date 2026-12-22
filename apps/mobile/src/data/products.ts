import { PLAN_LIMITS } from "@lakubos/core";
import type { CatalogPage, SyncEvent } from "@lakubos/schema";
import { ALL_ROWS, type Ctx, type Db, UserError } from "./context";
import { enqueue } from "./outbox";
import { getPlan, putSetting } from "./settings";
import { requirePermission } from "./users";

export interface Product {
  id: string;
  sku: string | null;
  name: string;
  price: number;
  cost: number;
  stock: number;
  active: number;
  /** null = pakai gambar default. */
  image_id: string | null;
}

export interface ProductInput {
  /** Kosong = produk baru. */
  id?: string;
  sku: string;
  name: string;
  price: number;
  cost: number;
  active: boolean;
  /** Cuma dipakai saat produk baru. */
  initialStock?: number;
}

export function listProducts(
  ctx: Ctx,
  search = "",
  includeInactive = false,
  page = ALL_ROWS,
): Promise<Array<Product>> {
  const term = `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`;
  return ctx.db.all<Product>(
    `SELECT * FROM products WHERE (name LIKE ? ESCAPE '\\' OR sku LIKE ? ESCAPE '\\') AND (active = 1 OR ?)
     ORDER BY active DESC, name COLLATE NOCASE, id LIMIT ? OFFSET ?`,
    [term, term, Number(includeInactive), page.limit, page.offset],
  );
}

export const getProduct = (ctx: Ctx, id: string) =>
  ctx.db.first<Product>("SELECT * FROM products WHERE id = ?", [id]);

export const findBySku = (ctx: Ctx, sku: string) =>
  ctx.db.first<Product>("SELECT * FROM products WHERE sku = ? AND active = 1", [sku.trim()]);

export async function saveProduct(ctx: Ctx, actorId: string, input: ProductInput): Promise<string> {
  const id = input.id ?? ctx.uuid();
  const name = input.name.trim();
  const sku = input.sku.trim() || null;
  if (!name || name.length > 120) throw new UserError("Nama produk wajib diisi, maksimal 120 huruf");
  if (input.price <= 0) throw new UserError("Harga jual wajib diisi");
  const { maxProducts } = PLAN_LIMITS[await getPlan(ctx)];

  await ctx.tx(async (db) => {
    await requirePermission(db, actorId, "product:manage");
    const old = await db.first<Product>("SELECT * FROM products WHERE id = ?", [id]);
    if (input.active && !old?.active) {
      const row = await db.first<{ n: number }>("SELECT COUNT(*) AS n FROM products WHERE active = 1");
      if ((row?.n ?? 0) >= maxProducts)
        throw new UserError(`Paket Free cuma bisa ${maxProducts} produk aktif`);
    }
    if (sku && (await db.first("SELECT 1 FROM products WHERE sku = ? AND id <> ?", [sku, id]))) {
      throw new UserError("SKU atau barcode ini sudah dipakai produk lain");
    }
    await db.run(
      `INSERT INTO products (id, sku, name, price, cost, active) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET sku = excluded.sku, name = excluded.name, price = excluded.price,
         cost = excluded.cost, active = excluded.active`,
      [id, sku, name, input.price, input.cost, Number(input.active)],
    );
    await enqueue(ctx, db, {
      type: "PRODUCT_SAVED",
      payload: { id, sku, name, price: input.price, cost: input.cost, active: input.active },
    });
    if (!old && input.initialStock)
      await changeStock(ctx, db, id, "INITIAL", input.initialStock, "Stok awal");
  });
  return id;
}

export async function receiveStock(
  ctx: Ctx,
  actorId: string,
  productId: string,
  qty: number,
  note: string,
): Promise<void> {
  if (!Number.isSafeInteger(qty) || qty <= 0) throw new UserError("Jumlah barang masuk minimal 1");
  await ctx.tx(async (db) => {
    await requirePermission(db, actorId, "product:manage");
    await changeStock(ctx, db, productId, "PURCHASE", qty, note.trim() || "Barang masuk");
  });
}

/** Stock opname: isi jumlah fisik, selisihnya dicatat sebagai penyesuaian. */
export async function countStock(
  ctx: Ctx,
  actorId: string,
  productId: string,
  counted: number,
  note: string,
): Promise<void> {
  if (!Number.isSafeInteger(counted) || counted < 0) throw new UserError("Jumlah fisik tidak valid");
  await ctx.tx(async (db) => {
    await requirePermission(db, actorId, "product:manage");
    const p = await db.first<Product>("SELECT * FROM products WHERE id = ?", [productId]);
    if (!p) throw new UserError("Produk tidak ditemukan");
    if (counted !== p.stock) {
      await changeStock(
        ctx,
        db,
        productId,
        "ADJUSTMENT",
        counted - p.stock,
        note.trim() || "Hitung ulang stok",
      );
    }
  });
}

async function changeStock(
  ctx: Ctx,
  db: Db,
  productId: string,
  type: "INITIAL" | "PURCHASE" | "ADJUSTMENT",
  qty: number,
  note: string,
) {
  const id = ctx.uuid();
  const createdAt = ctx.now().toISOString();
  await db.run("UPDATE products SET stock = stock + ? WHERE id = ?", [qty, productId]);
  await db.run("INSERT INTO stock_movements VALUES (?, ?, ?, ?, ?, ?)", [
    id,
    productId,
    type,
    qty,
    note,
    createdAt,
  ]);
  await enqueue(ctx, db, { type: "STOCK_MOVED", payload: { id, productId, type, qty, note, createdAt } });
}

export async function requireProductManager(ctx: Ctx, actorId: string): Promise<void> {
  await requirePermission(ctx.db, actorId, "product:manage");
}

export const saveImageId = (ctx: Ctx, productId: string, imageId: string | null) =>
  ctx.tx((db) => db.run("UPDATE products SET image_id = ? WHERE id = ?", [imageId, productId]));

export interface Catalog {
  version: string;
  items: CatalogPage["items"];
}

/** Samakan produk dan stok dengan server. Perubahan di HP yang belum terkirim tetap dipertahankan. */
export async function applyCatalog(ctx: Ctx, { version, items }: Catalog): Promise<void> {
  await ctx.tx(async (db) => {
    const { edited, stockDelta } = await pendingChanges(db);
    const local = new Map((await db.all<Product>("SELECT * FROM products")).map((p) => [p.id, p]));
    const changed = items
      .filter((item) => !edited.has(item.id))
      .map((item) => ({
        ...item,
        sku: item.sku || null,
        active: Number(item.active),
        image_id: item.imageId,
        stock: item.stock + (stockDelta.get(item.id) ?? 0),
      }))
      .filter((next) => {
        const old = local.get(next.id);
        return !old || PRODUCT_FIELDS.some((field) => old[field] !== next[field]);
      });

    // SKU harus unik di HP. Dikosongkan dulu, supaya dua produk yang bertukar SKU tidak bentrok.
    for (const { id } of changed) {
      await db.run("UPDATE products SET sku = NULL WHERE id = ?", [id]);
      local.delete(id);
    }
    const usedSkus = new Set([...local.values()].map((p) => p.sku));
    for (const p of changed) {
      const sku = usedSkus.has(p.sku) ? null : p.sku;
      if (sku) usedSkus.add(sku);
      await db.run(
        `INSERT INTO products (id, sku, name, price, cost, stock, active, image_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET sku = excluded.sku, name = excluded.name, price = excluded.price,
           cost = excluded.cost, stock = excluded.stock, active = excluded.active,
           image_id = excluded.image_id`,
        [p.id, sku, p.name, p.price, p.cost, p.stock, p.active, p.image_id],
      );
    }
    await putSetting(db, "catalogVersion", version);
  });
}

const PRODUCT_FIELDS = ["sku", "name", "price", "cost", "stock", "active", "image_id"] as const;

/** Perubahan yang masih antre di HP, jadi belum terhitung di angka server. */
async function pendingChanges(db: Db) {
  const edited = new Set<string>();
  const stockDelta = new Map<string, number>();
  const move = (productId: string, qty: number) =>
    stockDelta.set(productId, (stockDelta.get(productId) ?? 0) + qty);
  const rows = await db.all<{ type: string; payload: string }>(
    "SELECT type, payload FROM outbox WHERE status = 'PENDING' ORDER BY seq",
  );
  for (const row of rows) {
    const event = { type: row.type, payload: JSON.parse(row.payload) } as SyncEvent;
    if (event.type === "PRODUCT_SAVED") edited.add(event.payload.id);
    if (event.type === "STOCK_MOVED") move(event.payload.productId, event.payload.qty);
    if (event.type === "SALE_CREATED") for (const i of event.payload.items) move(i.productId, -i.qty);
    if (event.type === "SALE_VOIDED") {
      const items = await db.all<{ product_id: string; qty: number }>(
        "SELECT product_id, qty FROM sale_items WHERE sale_id = ?",
        [event.payload.saleId],
      );
      for (const i of items) move(i.product_id, i.qty);
    }
  }
  return { edited, stockDelta };
}
