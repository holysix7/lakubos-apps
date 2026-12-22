import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { PLAN_LIMITS } from "@lakubos/core";
import type { LoginRequest, LoginResponse, StoreSnapshot } from "@lakubos/schema";
import { and, count, eq, ne, sql } from "drizzle-orm";
import { dummyHash, hashPassword, sha256, verifyPassword } from "./auth.server";
import type { Db } from "./db.server";
import { localTime } from "./local-time";
import { createLimiter } from "./rate-limit.server";
import { devices, staff, stores } from "./schema.server";
import { getEntitlement } from "./subscription.server";

/** Pesannya aman ditampilkan ke owner. */
export class StaffError extends Error {}

const pinTries = createLimiter(10);

/** Hentikan request API dengan pesan yang bisa ditampilkan di HP. */
function reject(status: number, error: string, code?: string): never {
  throw Response.json({ error, code }, { status });
}

// ---------- Dipakai dashboard owner ----------

export function listStaff(db: Db, storeId: string) {
  return db
    .select({
      id: staff.id,
      username: staff.username,
      name: staff.name,
      role: staff.role,
      active: staff.active,
      mustChangePin: staff.mustChangePin,
      hasPin: sql<boolean>`${staff.pinHash} <> ''`,
    })
    .from(staff)
    .where(eq(staff.storeId, storeId))
    .orderBy(sql`${staff.active} DESC, ${staff.role} = 'OWNER' DESC`, staff.name);
}
export type StaffRow = Awaited<ReturnType<typeof listStaff>>[number];

const temporaryPin = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

/** Baris toko dikunci dulu, jadi dua permintaan bersamaan tidak bisa melewati batas paket. */
async function checkCashierLimit(tx: Db, storeId: string) {
  await tx.select({ id: stores.id }).from(stores).where(eq(stores.id, storeId)).for("update");
  const { maxCashiers } = PLAN_LIMITS[(await getEntitlement(tx, storeId)).plan];
  const [row] = await tx
    .select({ n: count() })
    .from(staff)
    .where(and(eq(staff.storeId, storeId), eq(staff.role, "CASHIER"), eq(staff.active, true)));
  if (row!.n >= maxCashiers) throw new StaffError(`Paket Free cuma bisa ${maxCashiers} kasir aktif`);
}

/** Mengembalikan PIN sementara. Cuma terlihat sekali, karena yang disimpan hash-nya. */
export async function addStaff(
  db: Db,
  storeId: string,
  input: { name: string; username: string; role: "ADMIN" | "CASHIER" },
): Promise<{ id: string; pin: string }> {
  const id = randomUUID();
  const pin = temporaryPin();
  const pinHash = await hashPassword(pin);
  await db.transaction(async (tx) => {
    if (input.role === "CASHIER") await checkCashierLimit(tx, storeId);
    const created = await tx
      .insert(staff)
      .values({ id, storeId, ...input, pinHash, mustChangePin: true, createdAt: new Date().toISOString() })
      .onConflictDoNothing({ target: [staff.storeId, staff.username] })
      .returning({ id: staff.id });
    if (created.length === 0) throw new StaffError(`Username ${input.username} sudah dipakai`);
  });
  return { id, pin };
}

const notOwner = (storeId: string, staffId: string) =>
  and(eq(staff.storeId, storeId), eq(staff.id, staffId), ne(staff.role, "OWNER"));

export async function setStaffActive(db: Db, storeId: string, staffId: string, active: boolean) {
  await db.transaction(async (tx) => {
    const [member] = await tx.select().from(staff).where(notOwner(storeId, staffId));
    if (!member) throw new StaffError("Akun tidak ditemukan");
    if (active && !member.active && member.role === "CASHIER") await checkCashierLimit(tx, storeId);
    await tx.update(staff).set({ active }).where(notOwner(storeId, staffId));
  });
}

export async function resetStaffPin(db: Db, storeId: string, staffId: string) {
  const pin = temporaryPin();
  const [member] = await db
    .update(staff)
    .set({ pinHash: await hashPassword(pin), pinVersion: sql`${staff.pinVersion} + 1`, mustChangePin: true })
    .where(notOwner(storeId, staffId))
    .returning({ name: staff.name });
  if (!member) throw new StaffError("Akun tidak ditemukan");
  pinTries.clear(staffId);
  return { name: member.name, pin };
}

/** Owner sudah login di web, jadi boleh langsung mengganti PIN-nya sendiri. */
export async function setOwnerPin(db: Db, storeId: string, pin: string) {
  const [owner] = await db
    .update(staff)
    .set({ pinHash: await hashPassword(pin), pinVersion: sql`${staff.pinVersion} + 1`, mustChangePin: false })
    .where(and(eq(staff.storeId, storeId), eq(staff.role, "OWNER")))
    .returning({ id: staff.id });
  if (owner) pinTries.clear(owner.id);
}

// ---------- Dipakai HP ----------

export async function storeSnapshot(db: Db, storeId: string): Promise<StoreSnapshot> {
  const [[store], members, entitlement] = await Promise.all([
    db
      .select({ id: stores.id, name: stores.name, code: stores.code })
      .from(stores)
      .where(eq(stores.id, storeId)),
    db
      .select({
        id: staff.id,
        username: staff.username,
        name: staff.name,
        role: staff.role,
        active: staff.active,
        pinVersion: staff.pinVersion,
      })
      .from(staff)
      .where(eq(staff.storeId, storeId)),
    getEntitlement(db, storeId),
  ]);
  return { store: store!, staff: members, entitlement };
}

async function checkPin(member: typeof staff.$inferSelect | undefined, key: string, pin: string) {
  if (pinTries.locked(key)) reject(429, "Terlalu banyak percobaan. Coba lagi 15 menit lagi.");
  const ok = await verifyPassword(pin, member?.pinHash || (await dummyHash));
  if (!member?.active || !member.pinHash || !ok) {
    pinTries.fail(key);
    return null;
  }
  pinTries.clear(key);
  return member;
}

/** Login pertama di sebuah HP. Satu warung cuma punya satu HP kasir yang aktif. */
export async function loginStaff(
  db: Db,
  input: LoginRequest,
  currentToken: string | null,
): Promise<LoginResponse> {
  const [found] = await db
    .select({ store: stores, member: staff })
    .from(stores)
    .innerJoin(staff, eq(staff.storeId, stores.id))
    .where(and(eq(stores.code, input.storeCode), eq(staff.username, input.username)));
  const key = found?.member.id ?? `${input.storeCode}:${input.username}`;
  const member = await checkPin(found?.member, key, input.pin);
  if (!found || !member) reject(401, "Kode warung, username, atau PIN salah");
  const { store } = found;
  if (input.knownStoreId && input.knownStoreId !== store.id) {
    reject(409, "Data di HP ini milik warung lain. Keluar dulu dari warung itu kalau mau pindah.");
  }

  const token = randomBytes(32).toString("base64url");
  await db.transaction(async (tx) => {
    await tx.select({ id: stores.id }).from(stores).where(eq(stores.id, store.id)).for("update");
    const existing = await tx.select().from(devices).where(eq(devices.storeId, store.id));
    const other = existing.find((device) => device.tokenHash !== sha256(currentToken ?? ""));
    if (other && !input.replaceDevice) {
      const seen = other.lastSeenAt
        ? `terakhir sync ${localTime(other.lastSeenAt, store.utcOffsetMinutes)}`
        : "belum pernah sync";
      reject(409, `Warung ini masih dipakai di ${other.name}, ${seen}.`, "DEVICE_EXISTS");
    }
    await tx.delete(devices).where(eq(devices.storeId, store.id));
    await tx.insert(devices).values({
      id: randomUUID(),
      storeId: store.id,
      name: input.deviceName,
      tokenHash: sha256(token),
      createdAt: new Date().toISOString(),
    });
  });
  return {
    token,
    staffId: member.id,
    mustChangePin: member.mustChangePin,
    snapshot: await storeSnapshot(db, store.id),
  };
}

async function requirePin(db: Db, storeId: string, staffId: string, pin: string) {
  const [found] = await db
    .select()
    .from(staff)
    .where(and(eq(staff.storeId, storeId), eq(staff.id, staffId)));
  // Bukan 401, karena 401 artinya HP-nya yang sudah dikeluarkan.
  return (await checkPin(found, staffId, pin)) ?? reject(403, "PIN salah");
}

export async function verifyStaffPin(db: Db, storeId: string, staffId: string, pin: string) {
  const { mustChangePin, pinVersion } = await requirePin(db, storeId, staffId, pin);
  return { mustChangePin, pinVersion };
}

export async function changeStaffPin(
  db: Db,
  storeId: string,
  staffId: string,
  currentPin: string,
  newPin: string,
): Promise<{ pinVersion: number }> {
  if (currentPin === newPin) reject(400, "PIN baru harus beda dari PIN sementara");
  const member = await requirePin(db, storeId, staffId, currentPin);
  const [changed] = await db
    .update(staff)
    .set({ pinHash: await hashPassword(newPin), pinVersion: member.pinVersion + 1, mustChangePin: false })
    // Kalau owner mereset PIN di saat yang sama, reset dari owner yang menang.
    .where(and(eq(staff.id, member.id), eq(staff.pinVersion, member.pinVersion)))
    .returning({ pinVersion: staff.pinVersion });
  return changed ?? reject(409, "PIN baru saja direset owner. Masuk lagi pakai PIN yang baru.");
}
