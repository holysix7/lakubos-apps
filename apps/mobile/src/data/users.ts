import { can, type Permission, PLAN_LIMITS, type Role } from "@lakubos/core";
import { type Ctx, type Db, UserError } from "./context";
import { getPlan, putSetting } from "./settings";

export interface User {
  id: string;
  name: string;
  role: Role;
}

const MAX_TRIES = 5;
const LOCK_MS = 30_000;
const tries = new Map<string, { count: number; lockedUntil: number }>();

async function hashPin(ctx: Ctx, pin: string): Promise<string> {
  if (!/^\d{6}$/.test(pin)) throw new UserError("PIN harus 6 angka");
  const salt = ctx.uuid();
  return `${salt}:${await ctx.sha256(`${salt}:${pin}`)}`;
}

function cleanName(name: string, label: string): string {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 80) throw new UserError(`${label} wajib diisi, maksimal 80 huruf`);
  return trimmed;
}

export async function setupStore(
  ctx: Ctx,
  input: { storeName: string; ownerName: string; pin: string },
): Promise<User> {
  const storeName = cleanName(input.storeName, "Nama toko");
  const user: User = { id: ctx.uuid(), name: cleanName(input.ownerName, "Nama owner"), role: "OWNER" };
  const pinHash = await hashPin(ctx, input.pin);
  await ctx.tx(async (db) => {
    if (await db.first("SELECT 1 FROM users")) throw new UserError("Toko sudah pernah dibuat di HP ini");
    await putSetting(db, "storeName", storeName);
    await insertUser(db, user, pinHash);
  });
  return user;
}

const insertUser = (db: Db, u: User, pinHash: string) =>
  db.run("INSERT INTO users (id, name, role, pin_hash) VALUES (?, ?, ?, ?)", [u.id, u.name, u.role, pinHash]);

export const listUsers = (ctx: Ctx) =>
  ctx.db.all<User>("SELECT id, name, role FROM users WHERE active = 1 ORDER BY role = 'CASHIER', name");

export async function addUser(
  ctx: Ctx,
  actor: User,
  input: { name: string; role: Role; pin: string },
): Promise<void> {
  if (!can(actor.role, "user:manage")) throw new UserError("Cuma owner yang bisa menambah pengguna");
  const user: User = { id: ctx.uuid(), name: cleanName(input.name, "Nama"), role: input.role };
  const pinHash = await hashPin(ctx, input.pin);
  const { maxCashiers } = PLAN_LIMITS[await getPlan(ctx)];
  await ctx.tx(async (db) => {
    if (user.role === "CASHIER") {
      const row = await db.first<{ n: number }>(
        "SELECT COUNT(*) AS n FROM users WHERE active = 1 AND role = 'CASHIER'",
      );
      if ((row?.n ?? 0) >= maxCashiers) throw new UserError(`Paket Free cuma bisa ${maxCashiers} kasir`);
    }
    await insertUser(db, user, pinHash);
  });
}

export async function removeUser(ctx: Ctx, actor: User, userId: string): Promise<void> {
  if (!can(actor.role, "user:manage")) throw new UserError("Cuma owner yang bisa menghapus pengguna");
  if (actor.id === userId) throw new UserError("Akun sendiri tidak bisa dihapus");
  await ctx.tx((db) => db.run("UPDATE users SET active = 0 WHERE id = ?", [userId]));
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
    "SELECT id, name, role, pin_hash FROM users WHERE id = ? AND active = 1",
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
