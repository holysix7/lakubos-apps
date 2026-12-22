import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "./db.server";
import { stores } from "./schema.server";

/** "Warung Berkah" jadi misalnya BERKAH2718: gampang disebut dan diketik kasir. */
export async function createStoreCode(db: Db, storeName: string): Promise<string> {
  const word = storeName
    .normalize("NFKD")
    .toUpperCase()
    .replace(/\b(WARUNG|TOKO|KIOS)\b/g, "")
    .replace(/[^A-Z]/g, "")
    .slice(0, 10);
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = `${word || "WARUNG"}${randomInt(1000, 10_000)}`;
    const [taken] = await db.select({ id: stores.id }).from(stores).where(eq(stores.code, code));
    if (!taken) return code;
  }
  throw new Error(`Kode warung untuk "${storeName}" habis`);
}
