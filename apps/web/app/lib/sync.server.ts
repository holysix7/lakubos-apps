import { calculateChange, calculateTotals } from "@lakubos/core";
import { type SyncEvent, type SyncResponse, syncEvent } from "@lakubos/schema";
import { type Db, tx } from "./db.server";

/** Data yang memang salah. Error lain (misalnya DB penuh) dibiarkan jadi 500 supaya HP coba lagi. */
class Rejected extends Error {}

export function applyEvents(
  db: Db,
  device: { id: string; storeId: string },
  events: { id: string }[],
): SyncResponse {
  const results: SyncResponse["results"] = [];
  for (const raw of events) {
    const parsed = syncEvent.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      results.push({
        id: raw.id,
        status: "REJECTED",
        reason: `Data tidak valid: ${issue?.path.join(".")} ${issue?.message}`,
      });
      continue;
    }
    try {
      const fresh = tx(db, () => {
        const inserted = db
          .prepare("INSERT INTO sync_events VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING")
          .run(device.storeId, raw.id, parsed.data.type, device.id, new Date().toISOString());
        if (inserted.changes === 0) return false;
        apply(db, device.storeId, parsed.data);
        return true;
      });
      results.push({ id: raw.id, status: fresh ? "ACCEPTED" : "DUPLICATE" });
    } catch (error) {
      if (!(error instanceof Rejected)) throw error;
      results.push({ id: raw.id, status: "REJECTED", reason: error.message });
    }
  }
  return { results };
}

function apply(db: Db, storeId: string, event: SyncEvent): void {
  switch (event.type) {
    case "PRODUCT_SAVED": {
      const p = event.payload;
      db.prepare(
        `INSERT INTO products (store_id, id, sku, name, price, cost, active) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (store_id, id) DO UPDATE SET sku = excluded.sku, name = excluded.name,
           price = excluded.price, cost = excluded.cost, active = excluded.active`,
      ).run(storeId, p.id, p.sku, p.name, p.price, p.cost, Number(p.active));
      return;
    }
    case "STOCK_MOVED": {
      const s = event.payload;
      moveStock(db, storeId, s.id, s.productId, s.type, s.qty, s.note, s.createdAt);
      return;
    }
    case "SHIFT_OPENED": {
      const s = event.payload;
      db.prepare(
        `INSERT INTO shifts (store_id, id, cashier_name, opening_cash, opened_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT DO NOTHING`,
      ).run(storeId, s.id, s.cashierName, s.openingCash, s.openedAt);
      return;
    }
    case "SHIFT_CLOSED": {
      const s = event.payload;
      const updated = db
        .prepare(
          `UPDATE shifts SET expected_cash = ?, counted_cash = ?, note = ?, closed_at = ?
           WHERE store_id = ? AND id = ? AND closed_at IS NULL`,
        )
        .run(s.expectedCash, s.countedCash, s.note, s.closedAt, storeId, s.shiftId);
      if (updated.changes === 0) throw new Rejected("Shift tidak ditemukan atau sudah ditutup");
      return;
    }
    case "SALE_CREATED": {
      const s = event.payload;
      const totals = checkTotals(s);
      const inserted = db
        .prepare(
          `INSERT INTO sales (store_id, id, number, shift_id, cashier_name, status, subtotal, discount, total, paid, created_at)
           VALUES (?, ?, ?, ?, ?, 'PAID', ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
        )
        .run(
          storeId,
          s.id,
          s.number,
          s.shiftId,
          s.cashierName,
          totals.subtotal,
          totals.discount,
          totals.total,
          s.paid,
          s.createdAt,
        );
      if (inserted.changes === 0) return;
      const insertItem = db.prepare("INSERT INTO sale_items VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
      for (const i of s.items) {
        insertItem.run(storeId, i.id, s.id, i.productId, i.name, i.price, i.cost, i.qty);
        moveStock(db, storeId, `sale:${i.id}`, i.productId, "SALE", -i.qty, s.number, s.createdAt);
      }
      return;
    }
    case "SALE_VOIDED": {
      const v = event.payload;
      const updated = db
        .prepare(
          `UPDATE sales SET status = 'VOID', void_reason = ?, voided_by = ?, voided_at = ?
           WHERE store_id = ? AND id = ? AND status = 'PAID'`,
        )
        .run(v.reason, v.approvedBy, v.voidedAt, storeId, v.saleId);
      if (updated.changes === 0) throw new Rejected("Transaksi tidak ditemukan atau sudah dibatalkan");
      const items = db
        .prepare("SELECT id, product_id, qty FROM sale_items WHERE store_id = ? AND sale_id = ?")
        .all(storeId, v.saleId) as { id: string; product_id: string; qty: number }[];
      for (const i of items) {
        moveStock(db, storeId, `void:${i.id}`, i.product_id, "VOID", i.qty, v.reason, v.voidedAt);
      }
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

function moveStock(
  db: Db,
  storeId: string,
  id: string,
  productId: string,
  type: string,
  qty: number,
  note: string,
  at: string,
) {
  db.prepare("INSERT INTO stock_movements VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING").run(
    storeId,
    id,
    productId,
    type,
    qty,
    note,
    at,
  );
}
