import * as Crypto from "expo-crypto";
import { openDatabaseAsync } from "expo-sqlite";
import { type Ctx, createTx, type Db } from "../data/context";
import { migrate } from "../data/migrations";

async function openCtx(): Promise<Ctx> {
  const sqlite = await openDatabaseAsync("lakubos.db");
  await sqlite.execAsync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  const db: Db = {
    run: async (sql, params = []) => void (await sqlite.runAsync(sql, params)),
    all: (sql, params = []) => sqlite.getAllAsync(sql, params),
    first: (sql, params = []) => sqlite.getFirstAsync(sql, params),
  };
  const ctx: Ctx = {
    db,
    tx: createTx(db),
    uuid: Crypto.randomUUID,
    now: () => new Date(),
    sha256: (text) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text),
  };
  await migrate(ctx);
  return ctx;
}

let ctx: Promise<Ctx> | undefined;
export const getCtx = () => (ctx ??= openCtx());
