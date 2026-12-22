import { activePlan, type Entitlement, FREE_ENTITLEMENT, OFFLINE_GRACE_MS, type Plan } from "@lakubos/core";
import type { Ctx, Db } from "./context";

type Key =
  | "storeName"
  | "storeCode"
  | "remoteStoreId"
  /** "1" = HP ini dikeluarkan dari warung dan harus login lagi. */
  | "disconnected"
  | "entitlement"
  | "entitlementHoldUntil"
  | "voice"
  | "lastSyncAt"
  /** Versi katalog terakhir dari server. Kosong = minta katalog lengkap di sync berikutnya. */
  | "catalogVersion";

export async function getSetting(ctx: Ctx, key: Key): Promise<string | null> {
  return (
    (await ctx.db.first<{ value: string }>("SELECT value FROM settings WHERE key = ?", [key]))?.value ?? null
  );
}

export function putSetting(db: Db, key: Key, value: string): Promise<void> {
  return db.run("INSERT INTO settings VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", [
    key,
    value,
  ]);
}

export const setSetting = (ctx: Ctx, key: Key, value: string) => ctx.tx((db) => putSetting(db, key, value));

export async function getEntitlement(ctx: Ctx): Promise<Entitlement> {
  const raw = await getSetting(ctx, "entitlement");
  return raw ? (JSON.parse(raw) as Entitlement) : FREE_ENTITLEMENT;
}

export async function getPlan(ctx: Ctx): Promise<Plan> {
  return activePlan(await getEntitlement(ctx), ctx.now().getTime(), OFFLINE_GRACE_MS);
}

export async function saveServerEntitlement(ctx: Ctx, e: Entitlement): Promise<void> {
  const hold = Number((await getSetting(ctx, "entitlementHoldUntil")) ?? 0);
  if (e.plan === "FREE" && ctx.now().getTime() < hold) return;
  await setSetting(ctx, "entitlement", JSON.stringify(e));
}

/** Setelah bayar, Pro langsung nyala. Jeda 10 menit kasih waktu webhook sampai ke server. */
export async function savePurchasedEntitlement(ctx: Ctx, e: Entitlement): Promise<void> {
  await ctx.tx(async (db) => {
    await putSetting(db, "entitlement", JSON.stringify(e));
    await putSetting(db, "entitlementHoldUntil", String(ctx.now().getTime() + 10 * 60_000));
  });
}
