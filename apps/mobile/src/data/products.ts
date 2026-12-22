import { PLAN_LIMITS } from "@lakubos/core";
import { type Ctx, type Db, UserError } from "./context";
import { enqueue } from "./outbox";
import { getPlan } from "./settings";
import { requirePermission } from "./users";

export interface Product {
  id: string;
  sku: string | null;
  name: string;
  price: number;
  cost: number;
  stock: number;
  active: number;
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

export function listProducts(ctx: Ctx, search = "", includeInactive = false): Promise<Array<Product>> {
  const term = `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`;
  return ctx.db.all<Product>(
    `SELECT * FROM products WHERE (name LIKE ? ESCAPE '\\' OR sku LIKE ? ESCAPE '\\') AND (active = 1 OR ?)
     ORDER BY active DESC, name COLLATE NOCASE`,
    [term, term, Number(includeInactive)],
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
