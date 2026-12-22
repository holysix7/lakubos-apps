import { cashDifference, expectedCash, formatRupiah } from "@lakubos/core";
import { type Ctx, type Db, UserError } from "./context";
import { enqueue } from "./outbox";
import { requirePermission } from "./users";

export interface Shift {
  id: string;
  user_id: string;
  cashier: string;
  opened_at: string;
  opening_cash: number;
}

const OPEN_SHIFT = `SELECT s.id, s.user_id, u.name AS cashier, s.opened_at, s.opening_cash
  FROM shifts s JOIN users u ON u.id = s.user_id WHERE s.closed_at IS NULL`;

export const currentShift = (ctx: Ctx, db: Db = ctx.db) => db.first<Shift>(OPEN_SHIFT);

export async function openShift(ctx: Ctx, userId: string, openingCash: number): Promise<void> {
  await ctx.tx(async (db) => {
    const user = await requirePermission(db, userId, "sale:create");
    if (await db.first(OPEN_SHIFT)) throw new UserError("Masih ada shift yang buka");
    const id = ctx.uuid();
    const openedAt = ctx.now().toISOString();
    await db.run("INSERT INTO shifts (id, user_id, opened_at, opening_cash) VALUES (?, ?, ?, ?)", [
      id,
      userId,
      openedAt,
      openingCash,
    ]);
    await enqueue(ctx, db, {
      type: "SHIFT_OPENED",
      payload: { id, cashierName: user.name, openingCash, openedAt },
    });
  });
}

export async function moveCash(
  ctx: Ctx,
  userId: string,
  type: "IN" | "OUT",
  amount: number,
  note: string,
): Promise<void> {
  if (amount <= 0) throw new UserError("Nominal wajib diisi");
  if (!note.trim()) throw new UserError("Catatan wajib diisi");
  await ctx.tx(async (db) => {
    await requirePermission(db, userId, "sale:create");
    const shift = await db.first<Shift>(OPEN_SHIFT);
    if (!shift) throw new UserError("Buka shift dulu");
    if (type === "OUT" && amount > (await cashInDrawer(db, shift)))
      throw new UserError("Uang di laci tidak cukup");
    await db.run("INSERT INTO cash_movements VALUES (?, ?, ?, ?, ?, ?)", [
      ctx.uuid(),
      shift.id,
      type,
      amount,
      note.trim(),
      ctx.now().toISOString(),
    ]);
  });
}

async function cashInDrawer(db: Db, shift: Shift): Promise<number> {
  const sales = await db.first<{ n: number }>(
    "SELECT COALESCE(SUM(total), 0) AS n FROM sales WHERE shift_id = ? AND status = 'PAID'",
    [shift.id],
  );
  const cash = await db.first<{ i: number; o: number }>(
    `SELECT COALESCE(SUM(CASE type WHEN 'IN' THEN amount END), 0) AS i,
            COALESCE(SUM(CASE type WHEN 'OUT' THEN amount END), 0) AS o
     FROM cash_movements WHERE shift_id = ?`,
    [shift.id],
  );
  return expectedCash({
    openingCash: shift.opening_cash,
    cashSales: sales?.n ?? 0,
    cashIn: cash?.i ?? 0,
    cashOut: cash?.o ?? 0,
  });
}

export interface ShiftResult {
  expected: number;
  counted: number;
  difference: number;
}

/**
 * Kasir hitung uang dulu tanpa lihat angka sistem. Kalau selisih dan belum ada catatan,
 * shift belum ditutup dan pesan errornya memberi tahu selisihnya.
 */
export async function closeShift(
  ctx: Ctx,
  userId: string,
  counted: number,
  note: string,
): Promise<ShiftResult> {
  return ctx.tx(async (db) => {
    const shift = await db.first<Shift>(OPEN_SHIFT);
    if (!shift) throw new UserError("Tidak ada shift yang buka");
    if (shift.user_id !== userId) await requirePermission(db, userId, "sale:void");
    const expected = await cashInDrawer(db, shift);
    const difference = cashDifference(expected, counted);
    if (difference !== 0 && !note.trim()) {
      throw new UserError(
        `Uang ${difference < 0 ? "kurang" : "lebih"} ${formatRupiah(Math.abs(difference))}. Hitung ulang, atau tulis catatannya.`,
      );
    }
    const closedAt = ctx.now().toISOString();
    await db.run(
      "UPDATE shifts SET closed_at = ?, expected_cash = ?, counted_cash = ?, note = ? WHERE id = ?",
      [closedAt, expected, counted, note.trim(), shift.id],
    );
    await enqueue(ctx, db, {
      type: "SHIFT_CLOSED",
      payload: {
        shiftId: shift.id,
        expectedCash: expected,
        countedCash: counted,
        note: note.trim(),
        closedAt,
      },
    });
    return { expected, counted, difference };
  });
}
