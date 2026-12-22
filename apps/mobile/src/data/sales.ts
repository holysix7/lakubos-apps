import { calculateChange, calculateTotals, type Recap, type Totals } from "@lakubos/core";
import { ALL_ROWS, type Ctx, localDayRange, UserError } from "./context";
import { enqueue } from "./outbox";
import type { Product } from "./products";
import { currentShift } from "./shifts";
import { requirePermission } from "./users";

export interface Sale {
  id: string;
  number: string;
  shift_id: string;
  cashier: string;
  status: "PAID" | "VOID";
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  change: number;
  created_at: string;
  void_reason: string | null;
}

export interface SaleItem {
  id: string;
  product_id: string;
  name: string;
  price: number;
  cost: number;
  qty: number;
}

export interface NewSale {
  /** Dibuat saat keranjang dimulai. Klik "Bayar" dua kali tetap jadi satu transaksi. */
  id: string;
  userId: string;
  lines: Array<{ productId: string; qty: number }>;
  discount: number;
  paid: number;
  /** Total yang dilihat kasir. Kalau harga berubah di tengah jalan, transaksi ditahan. */
  shownTotal: number;
}

const SALE = "SELECT s.*, u.name AS cashier FROM sales s JOIN users u ON u.id = s.user_id";

export async function createSale(ctx: Ctx, input: NewSale): Promise<void> {
  await ctx.tx(async (db) => {
    if (await db.first("SELECT 1 FROM sales WHERE id = ?", [input.id])) return;
    const user = await requirePermission(db, input.userId, "sale:create");
    const shift = await currentShift(ctx, db);
    if (!shift) throw new UserError("Buka shift dulu sebelum jualan");
    if (input.lines.length === 0) throw new UserError("Keranjang masih kosong");

    const items: Array<SaleItem> = [];
    for (const line of input.lines) {
      const p = await db.first<Product>("SELECT * FROM products WHERE id = ? AND active = 1", [
        line.productId,
      ]);
      if (!p) throw new UserError("Ada produk yang sudah tidak dijual. Hapus dari keranjang.");
      if (p.stock < line.qty) throw new UserError(`Stok ${p.name} tinggal ${p.stock}`);
      items.push({
        id: ctx.uuid(),
        product_id: p.id,
        name: p.name,
        price: p.price,
        cost: p.cost,
        qty: line.qty,
      });
    }

    let totals: Totals;
    let change: number;
    try {
      totals = calculateTotals(items, input.discount);
      if (totals.total !== input.shownTotal)
        throw new Error("Harga berubah. Hapus barangnya dari keranjang, lalu masukkan lagi.");
      change = calculateChange(totals.total, input.paid);
    } catch (error) {
      throw new UserError((error as Error).message);
    }

    const now = ctx.now();
    const createdAt = now.toISOString();
    const day = `${now.getFullYear()}${pad(now.getMonth() + 1, 2)}${pad(now.getDate(), 2)}`;
    const last = await db.first<{ n: number }>(
      "SELECT COALESCE(MAX(CAST(substr(number, 10) AS INTEGER)), 0) AS n FROM sales WHERE number LIKE ?",
      [`${day}-%`],
    );
    const number = `${day}-${pad((last?.n ?? 0) + 1, 4)}`;

    await db.run(
      `INSERT INTO sales (id, number, shift_id, user_id, status, subtotal, discount, total, paid, change, created_at)
       VALUES (?, ?, ?, ?, 'PAID', ?, ?, ?, ?, ?, ?)`,
      [
        input.id,
        number,
        shift.id,
        user.id,
        totals.subtotal,
        totals.discount,
        totals.total,
        input.paid,
        change,
        createdAt,
      ],
    );
    for (const i of items) {
      await db.run("INSERT INTO sale_items VALUES (?, ?, ?, ?, ?, ?, ?)", [
        i.id,
        input.id,
        i.product_id,
        i.name,
        i.price,
        i.cost,
        i.qty,
      ]);
      await db.run("UPDATE products SET stock = stock - ? WHERE id = ?", [i.qty, i.product_id]);
      await db.run("INSERT INTO stock_movements VALUES (?, ?, 'SALE', ?, ?, ?)", [
        ctx.uuid(),
        i.product_id,
        -i.qty,
        number,
        createdAt,
      ]);
    }
    await enqueue(ctx, db, {
      type: "SALE_CREATED",
      payload: {
        id: input.id,
        number,
        shiftId: shift.id,
        cashierName: user.name,
        discount: totals.discount,
        total: totals.total,
        paid: input.paid,
        createdAt,
        items: items.map(({ product_id, ...i }) => ({ ...i, productId: product_id })),
      },
    });
  });
}

/** Cuma bisa buat transaksi di shift yang masih buka. approverId harus sudah lolos cek PIN. */
export async function voidSale(ctx: Ctx, saleId: string, approverId: string, reason: string): Promise<void> {
  if (!reason.trim()) throw new UserError("Alasan pembatalan wajib diisi");
  await ctx.tx(async (db) => {
    const approver = await requirePermission(db, approverId, "sale:void");
    const sale = await db.first<Sale>(`${SALE} WHERE s.id = ?`, [saleId]);
    if (sale?.status !== "PAID") throw new UserError("Transaksi ini sudah dibatalkan");
    if ((await currentShift(ctx, db))?.id !== sale.shift_id) {
      throw new UserError("Shift transaksi ini sudah ditutup, jadi tidak bisa dibatalkan");
    }
    const at = ctx.now().toISOString();
    await db.run(
      "UPDATE sales SET status = 'VOID', void_reason = ?, voided_by = ?, voided_at = ? WHERE id = ?",
      [reason.trim(), approver.id, at, saleId],
    );
    const items = await db.all<SaleItem>("SELECT * FROM sale_items WHERE sale_id = ?", [saleId]);
    for (const i of items) {
      await db.run("UPDATE products SET stock = stock + ? WHERE id = ?", [i.qty, i.product_id]);
      await db.run("INSERT INTO stock_movements VALUES (?, ?, 'VOID', ?, ?, ?)", [
        ctx.uuid(),
        i.product_id,
        i.qty,
        sale.number,
        at,
      ]);
    }
    await enqueue(ctx, db, {
      type: "SALE_VOIDED",
      payload: { saleId, reason: reason.trim(), approvedBy: approver.name, voidedAt: at },
    });
  });
}

export async function getSale(
  ctx: Ctx,
  id: string,
): Promise<(Sale & { items: Array<SaleItem>; canVoid: boolean }) | null> {
  const sale = await ctx.db.first<Sale>(`${SALE} WHERE s.id = ?`, [id]);
  if (!sale) return null;
  const items = await ctx.db.all<SaleItem>("SELECT * FROM sale_items WHERE sale_id = ? ORDER BY rowid", [id]);
  const canVoid = sale.status === "PAID" && (await currentShift(ctx))?.id === sale.shift_id;
  return { ...sale, items, canVoid };
}

export const listSales = (ctx: Ctx, day: Date, page = ALL_ROWS) =>
  ctx.db.all<Sale>(
    `${SALE} WHERE s.created_at >= ? AND s.created_at < ? ORDER BY s.created_at DESC, s.id LIMIT ? OFFSET ?`,
    [...localDayRange(day), page.limit, page.offset],
  );

export interface DailyReport extends Omit<Recap, "storeName" | "dateText"> {
  grossProfit: number;
  voids: number;
  top: Array<{ product_id: string; name: string; qty: number }>;
}

export async function dailyReport(ctx: Ctx, day: Date): Promise<DailyReport> {
  const range = localDayRange(day);
  const s = await ctx.db.first<{ transactions: number; revenue: number; voids: number }>(
    `SELECT COALESCE(SUM(status = 'PAID'), 0) AS transactions, COALESCE(SUM(status = 'VOID'), 0) AS voids,
            COALESCE(SUM(CASE status WHEN 'PAID' THEN total END), 0) AS revenue
     FROM sales WHERE created_at >= ? AND created_at < ?`,
    range,
  );
  const i = await ctx.db.first<{ cost: number; qty: number }>(
    `SELECT COALESCE(SUM(i.cost * i.qty), 0) AS cost, COALESCE(SUM(i.qty), 0) AS qty
     FROM sale_items i JOIN sales s ON s.id = i.sale_id
     WHERE s.status = 'PAID' AND s.created_at >= ? AND s.created_at < ?`,
    range,
  );
  const top = await ctx.db.all<{ product_id: string; name: string; qty: number }>(
    `SELECT i.product_id, MAX(i.name) AS name, SUM(i.qty) AS qty FROM sale_items i JOIN sales s ON s.id = i.sale_id
     WHERE s.status = 'PAID' AND s.created_at >= ? AND s.created_at < ?
     GROUP BY i.product_id ORDER BY qty DESC, name LIMIT 5`,
    range,
  );
  const revenue = s?.revenue ?? 0;
  return {
    transactions: s?.transactions ?? 0,
    voids: s?.voids ?? 0,
    revenue,
    itemsSold: i?.qty ?? 0,
    grossProfit: revenue - (i?.cost ?? 0),
    top,
    topProduct: top[0]?.name ?? null,
  };
}

const pad = (n: number, width: number) => String(n).padStart(width, "0");
