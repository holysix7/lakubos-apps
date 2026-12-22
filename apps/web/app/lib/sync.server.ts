import { calculateChange, calculateTotals } from "@lakubos/core";
import { type SyncEvent, type SyncResponse, syncEvent } from "@lakubos/schema";
import { and, eq, isNull } from "drizzle-orm";
import { type Db, isBadDataError } from "./db.server";
import { products, saleItems, sales, shifts, stockMovements, syncEvents } from "./schema.server";

/** Data yang memang salah. Error lain (misalnya DB mati) dibiarkan jadi 500 supaya HP coba lagi. */
class Rejected extends Error {}

export async function applyEvents(
  db: Db,
  device: { id: string; storeId: string },
  events: Array<{ id: string }>,
): Promise<SyncResponse> {
  const results: SyncResponse["results"] = [];
  // Satu per satu, karena urutannya penting: transaksi harus masuk sebelum void-nya.
  for (const raw of events) results.push(await applyEvent(db, device, raw));
  return { results };
}

async function applyEvent(
  db: Db,
  device: { id: string; storeId: string },
  raw: { id: string },
): Promise<SyncResponse["results"][number]> {
  const parsed = syncEvent.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      id: raw.id,
      status: "REJECTED",
      reason: `Data tidak valid: ${issue?.path.join(".")} ${issue?.message}`,
    };
  }
  const event = parsed.data;
  try {
    const fresh = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(syncEvents)
        .values({
          storeId: device.storeId,
          id: event.id,
          type: event.type,
          deviceId: device.id,
          receivedAt: new Date().toISOString(),
        })
        .onConflictDoNothing()
        .returning({ id: syncEvents.id });
      if (inserted.length === 0) return false;
      await apply(tx, device.storeId, event);
      return true;
    });
    return { id: raw.id, status: fresh ? "ACCEPTED" : "DUPLICATE" };
  } catch (error) {
    if (error instanceof Rejected) return { id: raw.id, status: "REJECTED", reason: error.message };
    // Dicoba lagi pun hasilnya sama, jadi ditolak supaya tidak menahan antrean di HP.
    if (isBadDataError(error)) {
      console.error("Event sync ditolak database:", raw.id, error);
      return { id: raw.id, status: "REJECTED", reason: "Data tidak bisa disimpan" };
    }
    throw error;
  }
}

async function apply(db: Db, storeId: string, event: SyncEvent): Promise<void> {
  switch (event.type) {
    case "PRODUCT_SAVED": {
      const { id, ...values } = event.payload;
      await db
        .insert(products)
        .values({ storeId, id, ...values })
        .onConflictDoUpdate({ target: [products.storeId, products.id], set: values });
      return;
    }
    case "STOCK_MOVED":
      await moveStock(db, [{ storeId, ...event.payload }]);
      return;
    case "SHIFT_OPENED":
      await db
        .insert(shifts)
        .values({ storeId, ...event.payload })
        .onConflictDoNothing();
      return;
    case "SHIFT_CLOSED": {
      const { shiftId, ...values } = event.payload;
      const updated = await db
        .update(shifts)
        .set(values)
        .where(and(eq(shifts.storeId, storeId), eq(shifts.id, shiftId), isNull(shifts.closedAt)))
        .returning({ id: shifts.id });
      if (updated.length === 0) throw new Rejected("Shift tidak ditemukan atau sudah ditutup");
      return;
    }
    case "SALE_CREATED": {
      const { items, ...sale } = event.payload;
      const inserted = await db
        .insert(sales)
        .values({ storeId, ...sale, ...checkTotals(event.payload), status: "PAID" })
        .onConflictDoNothing()
        .returning({ id: sales.id });
      if (inserted.length === 0) return;
      await db.insert(saleItems).values(items.map((i) => ({ storeId, saleId: sale.id, ...i })));
      await moveStock(
        db,
        items.map((i) => ({
          storeId,
          id: `sale:${i.id}`,
          productId: i.productId,
          type: "SALE",
          qty: -i.qty,
          note: sale.number,
          createdAt: sale.createdAt,
        })),
      );
      return;
    }
    case "SALE_VOIDED": {
      const v = event.payload;
      const updated = await db
        .update(sales)
        .set({ status: "VOID", voidReason: v.reason, voidedBy: v.approvedBy, voidedAt: v.voidedAt })
        .where(and(eq(sales.storeId, storeId), eq(sales.id, v.saleId), eq(sales.status, "PAID")))
        .returning({ id: sales.id });
      if (updated.length === 0) throw new Rejected("Transaksi tidak ditemukan atau sudah dibatalkan");
      const items = await db
        .select({ id: saleItems.id, productId: saleItems.productId, qty: saleItems.qty })
        .from(saleItems)
        .where(and(eq(saleItems.storeId, storeId), eq(saleItems.saleId, v.saleId)));
      await moveStock(
        db,
        items.map((i) => ({
          storeId,
          id: `void:${i.id}`,
          productId: i.productId,
          type: "VOID",
          qty: i.qty,
          note: v.reason,
          createdAt: v.voidedAt,
        })),
      );
      return;
    }
  }
}

function checkTotals(s: Extract<SyncEvent, { type: "SALE_CREATED" }>["payload"]) {
  try {
    const totals = calculateTotals(s.items, s.discount);
    if (totals.total !== s.total) throw new Error("Total tidak cocok dengan hitungan server");
    calculateChange(totals.total, s.paid);
    return totals;
  } catch (error) {
    throw new Rejected(error instanceof Error ? error.message : "Transaksi tidak valid");
  }
}

function moveStock(db: Db, movements: Array<typeof stockMovements.$inferInsert>) {
  return db.insert(stockMovements).values(movements).onConflictDoNothing();
}
