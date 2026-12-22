import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { eq, TransactionRollbackError } from "drizzle-orm";
import { createContext, createCookieSessionStorage, type MiddlewareFunction, redirect } from "react-router";
import { type Db, getDb } from "./db.server";
import { createLimiter } from "./rate-limit.server";
import { devices, owners, staff, stores } from "./schema.server";
import { createStoreCode } from "./store-code.server";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));
}

/** Dipakai juga untuk PIN. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await scryptAsync(password, salt, 64)).toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt = "", hash = ""] = stored.split(":");
  const actual = await scryptAsync(password, Buffer.from(salt, "hex"), 64);
  const expected = Buffer.from(hash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// ---------- Owner (web) ----------

export interface Store {
  id: string;
  code: string;
  name: string;
  utcOffsetMinutes: number;
}

export async function registerOwner(
  db: Db,
  input: {
    storeName: string;
    ownerName: string;
    email: string;
    password: string;
    /** PIN owner untuk masuk di HP. */
    pin: string;
    utcOffsetMinutes: number;
  },
): Promise<string | null> {
  const email = input.email.trim().toLowerCase();
  const [passwordHash, pinHash] = await Promise.all([hashPassword(input.password), hashPassword(input.pin)]);
  const now = new Date().toISOString();
  const ownerId = randomUUID();
  const storeId = randomUUID();
  try {
    await db.transaction(async (tx) => {
      await tx.insert(stores).values({
        id: storeId,
        code: await createStoreCode(tx, input.storeName),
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
      await tx.insert(staff).values({
        id: randomUUID(),
        storeId,
        username: "owner",
        name: input.ownerName,
        role: "OWNER",
        pinHash,
        mustChangePin: false,
        createdAt: now,
      });
    });
  } catch (error) {
    if (error instanceof TransactionRollbackError) return null;
    throw error;
  }
  return ownerId;
}

const ownerLogins = createLimiter(10);
/** Tetap dihitung walau akunnya tidak ada, supaya waktunya tidak membocorkan akun yang terdaftar. */
export const dummyHash = hashPassword(randomUUID());

export async function loginOwner(
  db: Db,
  rawEmail: string,
  password: string,
): Promise<string | "LOCKED" | null> {
  const email = rawEmail.trim().toLowerCase();
  if (ownerLogins.locked(email)) return "LOCKED";

  const [owner] = await db
    .select({ id: owners.id, passwordHash: owners.passwordHash })
    .from(owners)
    .where(eq(owners.email, email));
  const ok = await verifyPassword(password, owner?.passwordHash ?? (await dummyHash));
  if (owner && ok) {
    ownerLogins.clear(email);
    return owner.id;
  }
  ownerLogins.fail(email);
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
    .select({
      id: stores.id,
      code: stores.code,
      name: stores.name,
      utcOffsetMinutes: stores.utcOffsetMinutes,
    })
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
