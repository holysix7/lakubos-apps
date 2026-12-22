import { type Ctx, type Db, UserError } from "./context";

// Urutannya mengikuti foreign key: yang merujuk dihapus duluan.
const STORE_TABLES = [
  "outbox",
  "stock_movements",
  "sale_items",
  "sales",
  "cash_movements",
  "shifts",
  "products",
  "users",
];

/** Tolak kalau masih ada yang cuma tersimpan di HP ini. */
export async function requireNothingUnsent(db: Db): Promise<void> {
  if (await db.first("SELECT 1 FROM shifts WHERE closed_at IS NULL")) {
    throw new UserError("Shift masih buka. Tutup shift dulu, lalu keluar dari warung.");
  }
  const row = await db.first<{ n: number }>("SELECT COUNT(*) AS n FROM outbox WHERE status = 'PENDING'");
  if (row?.n) {
    throw new UserError(`Masih ada ${row.n} data yang belum terkirim. Sambungkan internet, lalu coba lagi.`);
  }
}

/** Hapus semua data warung dari HP. `discardUnsent` = yang belum terkirim ikut dibuang. */
export async function wipeStore(ctx: Ctx, { discardUnsent }: { discardUnsent: boolean }): Promise<void> {
  await ctx.tx(async (db) => {
    if (!discardUnsent) await requireNothingUnsent(db);
    for (const table of STORE_TABLES) await db.run(`DELETE FROM ${table}`);
    // Suara adalah pengaturan HP, bukan milik warung.
    await db.run("DELETE FROM settings WHERE key <> 'voice'");
  });
}
