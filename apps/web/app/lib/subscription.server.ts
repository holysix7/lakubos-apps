import { activePlan, type Entitlement } from "@lakubos/core";
import { eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./db.server";
import { stores, subscriptions, webhookEvents } from "./schema.server";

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
export function applyRevenueCatEvent(db: Db, e: RevenueCatEvent): Promise<"APPLIED" | "IGNORED"> {
  return db.transaction(async (tx) => {
    const seen = await tx
      .insert(webhookEvents)
      .values({ id: e.id, type: e.type, receivedAt: new Date().toISOString() })
      .onConflictDoNothing()
      .returning({ id: webhookEvents.id });
    if (seen.length === 0) return "IGNORED";
    if (!LIFECYCLE.has(e.type) || !e.entitlement_ids?.includes(PRO_ENTITLEMENT)) return "IGNORED";
    // ID anonim dari RevenueCat bukan UUID, jadi pasti bukan toko.
    const storeId = z.uuid().safeParse(e.app_user_id).data;
    if (!storeId) return "IGNORED";
    const [store] = await tx.select({ id: stores.id }).from(stores).where(eq(stores.id, storeId));
    if (!store) return "IGNORED";

    const expired = e.type === "EXPIRATION";
    const values = {
      plan: expired ? ("FREE" as const) : ("PRO" as const),
      expiresAtMs:
        expired || e.expiration_at_ms == null
          ? null
          : Math.max(e.expiration_at_ms, e.grace_period_expiration_at_ms ?? 0),
      lastEventAtMs: e.event_timestamp_ms,
    };
    // Webhook bisa datang tidak berurutan, jadi event lama tidak boleh menimpa yang baru.
    const applied = await tx
      .insert(subscriptions)
      .values({ storeId, ...values })
      .onConflictDoUpdate({
        target: subscriptions.storeId,
        set: values,
        setWhere: gte(sql`excluded.last_event_at_ms`, subscriptions.lastEventAtMs),
      })
      .returning({ storeId: subscriptions.storeId });
    return applied.length > 0 ? "APPLIED" : "IGNORED";
  });
}

export async function getEntitlement(db: Db, storeId: string, now = Date.now()): Promise<Entitlement> {
  const [row] = await db
    .select({ plan: subscriptions.plan, expiresAt: subscriptions.expiresAtMs })
    .from(subscriptions)
    .where(eq(subscriptions.storeId, storeId));
  if (!row || activePlan(row, now) === "FREE") return { plan: "FREE", expiresAt: null };
  return row;
}
