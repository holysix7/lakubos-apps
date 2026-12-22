import { activePlan, type Entitlement, type Plan } from "@lakubos/core";
import { z } from "zod";
import { type Db, tx } from "./db.server";

/** Harus sama dengan ID entitlement di RevenueCat. */
const PRO_ENTITLEMENT = "pro";

export const revenueCatWebhook = z.object({
  event: z
    .object({
      id: z.string(),
      type: z.string(),
      event_timestamp_ms: z.number(),
      app_user_id: z.string().optional(),
      entitlement_ids: z.array(z.string()).nullish(),
      expiration_at_ms: z.number().nullish(),
      grace_period_expiration_at_ms: z.number().nullish(),
    })
    .loose(),
});
type RevenueCatEvent = z.infer<typeof revenueCatWebhook>["event"];

const LIFECYCLE = new Set([
  "INITIAL_PURCHASE",
  "RENEWAL",
  "CANCELLATION", // tetap aktif sampai masa berlakunya habis
  "UNCANCELLATION",
  "PRODUCT_CHANGE",
  "BILLING_ISSUE",
  "SUBSCRIPTION_EXTENDED",
  "REFUND_REVERSED",
  "EXPIRATION",
]);

/** app_user_id = ID toko, jadi langganan nempel ke toko dan bukan ke orangnya. */
export function applyRevenueCatEvent(db: Db, e: RevenueCatEvent): "APPLIED" | "IGNORED" {
  return tx(db, () => {
    const seen = db
      .prepare("INSERT INTO webhook_events VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
      .run(e.id, e.type, new Date().toISOString());
    if (seen.changes === 0) return "IGNORED";
    if (!LIFECYCLE.has(e.type) || !e.entitlement_ids?.includes(PRO_ENTITLEMENT)) return "IGNORED";
    if (!db.prepare("SELECT 1 FROM stores WHERE id = ?").get(e.app_user_id ?? "")) return "IGNORED";

    const expired = e.type === "EXPIRATION";
    const expiresAt = expired
      ? null
      : e.expiration_at_ms == null
        ? null
        : Math.max(e.expiration_at_ms, e.grace_period_expiration_at_ms ?? 0);
    // Webhook bisa datang tidak berurutan, jadi event lama tidak boleh menimpa yang baru.
    const result = db
      .prepare(
        `INSERT INTO subscriptions VALUES (?, ?, ?, ?)
         ON CONFLICT (store_id) DO UPDATE SET plan = excluded.plan, expires_at = excluded.expires_at,
           last_event_at = excluded.last_event_at
         WHERE excluded.last_event_at >= subscriptions.last_event_at`,
      )
      .run(e.app_user_id!, expired ? "FREE" : "PRO", expiresAt, e.event_timestamp_ms);
    return result.changes > 0 ? "APPLIED" : "IGNORED";
  });
}

export function getEntitlement(db: Db, storeId: string, now = Date.now()): Entitlement {
  const row = db
    .prepare("SELECT plan, expires_at AS expiresAt FROM subscriptions WHERE store_id = ?")
    .get(storeId) as { plan: Plan; expiresAt: number | null } | undefined;
  if (!row || activePlan(row, now) === "FREE") return { plan: "FREE", expiresAt: null };
  return { plan: row.plan, expiresAt: row.expiresAt };
}
