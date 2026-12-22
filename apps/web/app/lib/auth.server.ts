import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { createContext, createCookieSessionStorage, type MiddlewareFunction, redirect } from "react-router";
import { type Db, getDb, tx } from "./db.server";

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
  utc_offset_minutes: number;
}

export async function registerOwner(
  db: Db,
  input: { storeName: string; email: string; password: string; utcOffsetMinutes: number },
): Promise<string | null> {
  const email = input.email.trim().toLowerCase();
  const passwordHash = await hashPassword(input.password);
  const now = new Date().toISOString();
  const ownerId = randomUUID();
  return tx(db, () => {
    if (db.prepare("SELECT 1 FROM owners WHERE email = ?").get(email)) return null;
    const storeId = randomUUID();
    db.prepare("INSERT INTO stores VALUES (?, ?, ?, ?)").run(
      storeId,
      input.storeName,
      input.utcOffsetMinutes,
      now,
    );
    db.prepare("INSERT INTO owners VALUES (?, ?, ?, ?, ?)").run(ownerId, storeId, email, passwordHash, now);
    return ownerId;
  });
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

  const owner = db.prepare("SELECT id, password_hash FROM owners WHERE email = ?").get(email) as
    | { id: string; password_hash: string }
    | undefined;
  // Tetap hitung hash walau email tidak ada, supaya waktunya tidak membocorkan email terdaftar.
  const ok = await verifyPassword(password, owner?.password_hash ?? (await dummyHash));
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
      secrets: [secret ?? "dev-only-secret"],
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
  return getDb()
    .prepare(
      `SELECT s.id, s.name, s.utc_offset_minutes FROM owners o
       JOIN stores s ON s.id = o.store_id WHERE o.id = ?`,
    )
    .get(session.get("ownerId") ?? "") as Store | undefined;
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

export function createPairingCode(db: Db, storeId: string, now = Date.now()): string {
  const code = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  db.prepare("DELETE FROM pairing_codes WHERE store_id = ? OR expires_at < ?").run(storeId, now);
  db.prepare("INSERT INTO pairing_codes VALUES (?, ?, ?)").run(sha256(code), storeId, now + PAIRING_TTL_MS);
  return code;
}

export function pairDevice(db: Db, code: string, deviceName: string, now = Date.now()) {
  return tx(db, () => {
    const row = db
      .prepare(
        `DELETE FROM pairing_codes WHERE code_hash = ? AND expires_at >= ?
         RETURNING store_id`,
      )
      .get(sha256(code), now) as { store_id: string } | undefined;
    if (!row) return null;
    const token = randomBytes(32).toString("base64url");
    db.prepare("INSERT INTO devices (id, store_id, name, token_hash, created_at) VALUES (?, ?, ?, ?, ?)").run(
      randomUUID(),
      row.store_id,
      deviceName,
      sha256(token),
      new Date(now).toISOString(),
    );
    const store = db.prepare("SELECT name FROM stores WHERE id = ?").get(row.store_id) as { name: string };
    return { token, storeId: row.store_id, storeName: store.name };
  });
}

export function storeHasDevice(db: Db, storeId: string): boolean {
  return db.prepare("SELECT 1 FROM devices WHERE store_id = ? LIMIT 1").get(storeId) !== undefined;
}

export function requireDevice(db: Db, request: Request): { id: string; storeId: string } {
  const token = /^Bearer (.+)$/.exec(request.headers.get("Authorization") ?? "")?.[1] ?? "";
  const device = db
    .prepare("UPDATE devices SET last_seen_at = ? WHERE token_hash = ? RETURNING id, store_id AS storeId")
    .get(new Date().toISOString(), sha256(token)) as { id: string; storeId: string } | undefined;
  if (!device) throw Response.json({ error: "HP ini belum terhubung ke toko" }, { status: 401 });
  return device;
}
