// JavaScript biasa supaya bisa jalan di production tanpa tool tambahan.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

if (existsSync(".env")) process.loadEnvFile(".env");
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL belum diisi. Lihat apps/web/.env.example");

async function connect() {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}

/** Cuma untuk laptop. Di server, database dibuat lewat penyedia hosting-nya. */
async function createLocalDatabase() {
  const admin = new URL(url);
  const name = decodeURIComponent(admin.pathname.slice(1));
  admin.pathname = "/postgres";
  const client = new pg.Client({ connectionString: admin.href });
  await client.connect();
  try {
    await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`);
    console.log(`Database ${name} dibuat.`);
  } finally {
    await client.end();
  }
}

const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
const client = await connect().catch(async (error) => {
  if (error.code !== "3D000" || !isLocal) throw error;
  await createLocalDatabase();
  return connect();
});
try {
  await migrate(drizzle({ client }), {
    migrationsFolder: fileURLToPath(new URL("./migrations", import.meta.url)),
  });
  console.log("Migration selesai.");
} finally {
  await client.end();
}
