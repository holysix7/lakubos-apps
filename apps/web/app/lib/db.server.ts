import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import pg from "pg";

/** Cocok untuk koneksi biasa, transaksi, dan PGlite di unit test. */
export type Db = PgDatabase<PgQueryResultHKT>;

function connect(): Db {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL belum diisi. Lihat apps/web/.env.example");
  const pool = new pg.Pool({ connectionString });
  // Tanpa ini, koneksi menganggur yang diputus Postgres akan mematikan server.
  pool.on("error", (error) => console.error("Koneksi Postgres terputus:", error.message));
  return drizzle({ client: pool, casing: "snake_case" });
}

let shared: Db | undefined;
export function getDb(): Db {
  shared ??= connect();
  return shared;
}

/** Postgres menolak isi datanya (format, batas angka, data bentrok), bukan server yang bermasalah. */
export function isBadDataError(error: unknown): boolean {
  const cause = error instanceof Error ? (error.cause ?? error) : undefined;
  const code = cause && typeof cause === "object" && "code" in cause ? String(cause.code) : "";
  return /^2[23]/.test(code);
}
