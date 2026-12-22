import { can, type Permission, type Role } from "@lakubos/core";
import type { StoreSnapshot } from "@lakubos/schema";
import { type Ctx, type Db, UserError } from "./context";
import { putSetting } from "./settings";

export interface User {
  id: string;
  name: string;
  role: Role;
}

const MAX_TRIES = 5;
const LOCK_MS = 30_000;
const tries = new Map<string, { count: number; lockedUntil: number }>();

export const listUsers = (ctx: Ctx) =>
  ctx.db.all<User>("SELECT id, name, role FROM users WHERE active = 1 ORDER BY role = 'CASHIER', name");

export const findUser = (ctx: Ctx, id: string) =>
  ctx.db.first<User>("SELECT id, name, role FROM users WHERE id = ? AND active = 1", [id]);

/** Samakan warung dan pengguna dengan server. PIN yang sudah diganti di server dilupakan di HP. */
export async function applySnapshot(ctx: Ctx, { store, staff }: StoreSnapshot): Promise<void> {
  await ctx.tx(async (db) => {
    await putSetting(db, "remoteStoreId", store.id);
    await putSetting(db, "storeName", store.name);
    await putSetting(db, "storeCode", store.code);
    await db.run("UPDATE users SET active = 0");
    for (const s of staff) {
      await db.run(
        `INSERT INTO users (id, username, name, role, active, pin_version, pin_hash) VALUES (?, ?, ?, ?, ?, ?, '')
         ON CONFLICT (id) DO UPDATE SET username = excluded.username, name = excluded.name,
           role = excluded.role, active = excluded.active, pin_version = excluded.pin_version,
           pin_hash = CASE WHEN pin_version = excluded.pin_version THEN pin_hash ELSE '' END`,
        [s.id, s.username, s.name, s.role, Number(s.active), s.pinVersion],
      );
    }
  });
}

/** false = orang ini belum pernah masuk di HP ini, atau PIN-nya sudah diganti. PIN harus dicek ke server. */
export async function hasLocalPin(ctx: Ctx, userId: string): Promise<boolean> {
  const row = await ctx.db.first("SELECT 1 FROM users WHERE id = ? AND active = 1 AND pin_hash <> ''", [
    userId,
  ]);
  return row !== null;
}

/** Simpan hash PIN yang sudah dibenarkan server, supaya berikutnya bisa masuk tanpa internet. */
export async function savePin(ctx: Ctx, userId: string, pin: string, pinVersion: number): Promise<void> {
  const salt = ctx.uuid();
  const hash = `${salt}:${await ctx.sha256(`${salt}:${pin}`)}`;
  await ctx.tx((db) =>
    db.run("UPDATE users SET pin_hash = ?, pin_version = ? WHERE id = ?", [hash, pinVersion, userId]),
  );
}

export async function verifyPin(ctx: Ctx, userId: string, pin: string): Promise<User> {
  const now = ctx.now().getTime();
  const attempt = tries.get(userId) ?? { count: 0, lockedUntil: 0 };
  if (now < attempt.lockedUntil) {
    throw new UserError(
      `Terlalu banyak salah. Coba lagi ${Math.ceil((attempt.lockedUntil - now) / 1000)} detik lagi`,
    );
  }
  const row = await ctx.db.first<User & { pin_hash: string }>(
    "SELECT id, name, role, pin_hash FROM users WHERE id = ? AND active = 1 AND pin_hash <> ''",
    [userId],
  );
  const [salt, hash] = (row?.pin_hash ?? ":").split(":");
  if (!row || (await ctx.sha256(`${salt}:${pin}`)) !== hash) {
    const count = attempt.count + 1;
    tries.set(
      userId,
      count >= MAX_TRIES ? { count: 0, lockedUntil: now + LOCK_MS } : { count, lockedUntil: 0 },
    );
    throw new UserError("PIN salah");
  }
  tries.delete(userId);
  return { id: row.id, name: row.name, role: row.role };
}

/** Role selalu dibaca ulang dari database, bukan dari layar. */
export async function requirePermission(db: Db, userId: string, permission: Permission): Promise<User> {
  const user = await db.first<User>("SELECT id, name, role FROM users WHERE id = ? AND active = 1", [userId]);
  if (!user || !can(user.role, permission)) throw new UserError("Kamu tidak punya akses untuk ini");
  return user;
}
