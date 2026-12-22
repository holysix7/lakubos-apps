import { SYNC_BATCH_SIZE, type SyncEvent, type SyncEventInput, type SyncResponse } from "@lakubos/schema";
import type { Ctx, Db } from "./context";
import { putSetting } from "./settings";

/** Dipanggil di transaksi yang sama dengan perubahan datanya, jadi tidak ada data yang lupa dikirim. */
export async function enqueue(ctx: Ctx, db: Db, event: SyncEventInput): Promise<void> {
  await db.run("INSERT INTO outbox (id, type, payload) VALUES (?, ?, ?)", [
    ctx.uuid(),
    event.type,
    JSON.stringify(event.payload),
  ]);
}

/** Kirim antrean sesuai urutan kejadian. Aman diulang karena server mengenali ID event. */
export async function pushOutbox(
  ctx: Ctx,
  send: (events: Array<SyncEvent>) => Promise<SyncResponse>,
): Promise<void> {
  for (;;) {
    const rows = await ctx.db.all<{ id: string; type: string; payload: string }>(
      "SELECT id, type, payload FROM outbox WHERE status = 'PENDING' ORDER BY seq LIMIT ?",
      [SYNC_BATCH_SIZE],
    );
    if (rows.length === 0) return;
    const { results } = await send(
      rows.map((r) => ({ id: r.id, type: r.type, payload: JSON.parse(r.payload) }) as SyncEvent),
    );
    const byId = new Map(results.map((r) => [r.id, r]));
    if (rows.some((r) => !byId.has(r.id))) throw new Error("Jawaban server tidak lengkap");
    await ctx.tx(async (db) => {
      for (const r of byId.values()) {
        await db.run("UPDATE outbox SET status = ?, error = ? WHERE id = ?", [
          r.status === "REJECTED" ? "REJECTED" : "SENT",
          r.reason ?? null,
          r.id,
        ]);
      }
      // Yang ditolak server cuma ada di HP. Ambil ulang katalog supaya produk dan stoknya sama lagi.
      if (results.some((r) => r.status === "REJECTED")) await putSetting(db, "catalogVersion", "");
    });
  }
}

export async function outboxStatus(ctx: Ctx) {
  const row = await ctx.db.first<{ pending: number; rejected: number }>(
    `SELECT COALESCE(SUM(status = 'PENDING'), 0) AS pending, COALESCE(SUM(status = 'REJECTED'), 0) AS rejected FROM outbox`,
  );
  const errors = await ctx.db.all<{ id: string; type: string; error: string }>(
    "SELECT id, type, error FROM outbox WHERE status = 'REJECTED' ORDER BY seq DESC LIMIT 5",
  );
  return { pending: row?.pending ?? 0, rejected: row?.rejected ?? 0, errors };
}
