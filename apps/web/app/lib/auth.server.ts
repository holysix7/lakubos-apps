import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gte, lt, or, TransactionRollbackError } from "drizzle-orm";
import { createContext, createCookieSessionStorage, type MiddlewareFunction, redirect } from "react-router";
import { type Db, getDb } from "./db.server";
import { devices, owners, pairingCodes, stores } from "./schema.server";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await scryptAsync(password, salt, 64)).toString("hex")}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt = "", hash = ""] = stored.split(":");
  const actual = await scryptAsync(password, Buffer.from(salt, "hex"), 64);
  const expected = Buffer.from(hash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// ---------- Owner (web) ----------

export interface Store {
  id: string;
  name: string;
  utcOffsetMinutes: number;
}

export async function registerOwner(
  db: Db,
  input: { storeName: string; email: string; password: string; utcOffsetMinutes: number },
): Promise<string | null> {
  const email = input.email.trim().toLowerCase();
  const passwordHash = await hashPassword(input.password);
  const now = new Date().toISOString();
  const ownerId = randomUUID();
  const storeId = randomUUID();
  try {
    await db.transaction(async (tx) => {
      await tx.insert(stores).values({
        id: storeId,
        name: input.storeName,
        utcOffsetMinutes: input.utcOffsetMinutes,
        createdAt: now,
      });
      const created = await tx
        .insert(owners)
        .values({ id: ownerId, storeId, email, passwordHash, createdAt: now })
        .onConflictDoNothing({ target: owners.email })
        .returning({ id: owners.id });
      // Email sudah dipakai: tokonya ikut dibatalkan.
      if (created.length === 0) tx.rollback();
    });
  } catch (error) {
    if (error instanceof TransactionRollbackError) return null;
    throw error;
  }
  return ownerId;
}

const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60_000;
// Cukup buat satu proses server. Kalau nanti lebih dari satu instance, pindahin ke Redis/DB.
const failures = new Map<string, { count: number; resetAt: number }>();
const dummyHash = hashPassword(randomUUID());

export async function loginOwner(
  db: Db,
  rawEmail: string,
  password: string,
): Promise<string | "LOCKED" | null> {
  const email = rawEmail.trim().toLowerCase();
  const now = Date.now();
  const entry = failures.get(email);
  if (entry && entry.resetAt > now && entry.count >= MAX_FAILURES) return "LOCKED";

  const [owner] = await db
    .select({ id: owners.id, passwordHash: owners.passwordHash })
    .from(owners)
    .where(eq(owners.email, email));
  // Tetap hitung hash walau email tidak ada, supaya waktunya tidak membocorkan email terdaftar.
  const ok = await verifyPassword(password, owner?.passwordHash ?? (await dummyHash));
  if (owner && ok) {
    failures.delete(email);
    return owner.id;
  }
  if (failures.size > 10_000) failures.clear();
  const active = failures.get(email);
  failures.set(
    email,
    active && active.resetAt > now
      ? { ...active, count: active.count + 1 }
      : { count: 1, resetAt: now + WINDOW_MS },
  );
  return null;
}

function sessionStorage() {
  const secret = process.env.SESSION_SECRET;
  const production = process.env.NODE_ENV === "production";
  if (!secret && production) throw new Error("SESSION_SECRET wajib diisi di production");
  return createCookieSessionStorage<{ ownerId: string }>({
    cookie: {
      name: "lakubos_session",
      httpOnly: true,
      sameSite: "lax",
      secure: production && process.env.INSECURE_COOKIES !== "true",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
      secrets: [secret || "dev-only-secret"],
    },
  });
}

export async function startSession(ownerId: string) {
  const storage = sessionStorage();
  const session = await storage.getSession();
  session.set("ownerId", ownerId);
  return redirect("/dashboard", { headers: { "Set-Cookie": await storage.commitSession(session) } });
}

export async function endSession(request: Request) {
  const storage = sessionStorage();
  const session = await storage.getSession(request.headers.get("Cookie"));
  return redirect("/login", { headers: { "Set-Cookie": await storage.destroySession(session) } });
}

async function findStore(request: Request): Promise<Store | undefined> {
  const session = await sessionStorage().getSession(request.headers.get("Cookie"));
  const ownerId = session.get("ownerId");
  if (!ownerId) return undefined;
  const [store] = await getDb()
    .select({ id: stores.id, name: stores.name, utcOffsetMinutes: stores.utcOffsetMinutes })
    .from(owners)
    .innerJoin(stores, eq(stores.id, owners.storeId))
    .where(eq(owners.id, ownerId));
  return store;
}

/** Toko milik owner yang login. Sengaja tanpa nilai awal: dibaca di luar grup protected langsung error. */
export const storeContext = createContext<Store>();

export const authMiddleware: MiddlewareFunction<Response> = async ({ request, context }) => {
  const store = await findStore(request);
  if (!store) throw redirect("/login");
  context.set(storeContext, store);
};

export const guestMiddleware: MiddlewareFunction<Response> = async ({ request }) => {
  if (await findStore(request)) throw redirect("/dashboard");
};

// ---------- HP kasir (API) ----------

// Tanpa I, L, O, 0, 1 supaya tidak salah baca.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const PAIRING_TTL_MS = 10 * 60_000;

export async function createPairingCode(db: Db, storeId: string, now = Date.now()): Promise<string> {
  const code = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  await db.transaction(async (tx) => {
    await tx
      .delete(pairingCodes)
      .where(or(eq(pairingCodes.storeId, storeId), lt(pairingCodes.expiresAt, new Date(now).toISOString())));
    await tx
      .insert(pairingCodes)
      .values({ codeHash: sha256(code), storeId, expiresAt: new Date(now + PAIRING_TTL_MS).toISOString() });
  });
  return code;
}

export function pairDevice(db: Db, code: string, deviceName: string, now = Date.now()) {
  const at = new Date(now).toISOString();
  return db.transaction(async (tx) => {
    const [pairing] = await tx
      .delete(pairingCodes)
      .where(and(eq(pairingCodes.codeHash, sha256(code)), gte(pairingCodes.expiresAt, at)))
      .returning({ storeId: pairingCodes.storeId });
    if (!pairing) return null;
    const token = randomBytes(32).toString("base64url");
    await tx.insert(devices).values({
      id: randomUUID(),
      storeId: pairing.storeId,
      name: deviceName,
      tokenHash: sha256(token),
      createdAt: at,
    });
    const [store] = await tx.select({ name: stores.name }).from(stores).where(eq(stores.id, pairing.storeId));
    return { token, storeId: pairing.storeId, storeName: store!.name };
  });
}

export async function storeHasDevice(db: Db, storeId: string): Promise<boolean> {
  const rows = await db.select({ id: devices.id }).from(devices).where(eq(devices.storeId, storeId)).limit(1);
  return rows.length > 0;
}

export async function requireDevice(db: Db, request: Request): Promise<{ id: string; storeId: string }> {
  const token = /^Bearer (.+)$/.exec(request.headers.get("Authorization") ?? "")?.[1] ?? "";
  const [device] = await db
    .update(devices)
    .set({ lastSeenAt: new Date().toISOString() })
    .where(eq(devices.tokenHash, sha256(token)))
    .returning({ id: devices.id, storeId: devices.storeId });
  if (!device) throw Response.json({ error: "HP ini belum terhubung ke toko" }, { status: 401 });
  return device;
}
