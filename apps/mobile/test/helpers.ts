import { createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { type Ctx, createTx, type Db } from "../src/data/context";
import { migrate } from "../src/data/migrations";

/** Ctx yang sama persis dengan di HP, tapi pakai SQLite bawaan Node. */
export async function testCtx(clock: { now: Date }): Promise<Ctx> {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  const db: Db = {
    run: async (sql, params = []) => void sqlite.prepare(sql).run(...params),
    all: async <T>(sql: string, params: Array<string | number | null> = []) =>
      sqlite
        .prepare(sql)
        .all(...params)
        .map((r) => ({ ...r })) as Array<T>,
    first: async <T>(sql: string, params: Array<string | number | null> = []) =>
      (sqlite.prepare(sql).get(...params) as T | undefined) ?? null,
  };
  const ctx: Ctx = {
    db,
    tx: createTx(db),
    uuid: randomUUID,
    now: () => clock.now,
    sha256: async (text) => createHash("sha256").update(text).digest("hex"),
  };
  await migrate(ctx);
  return ctx;
}
