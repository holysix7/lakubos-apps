export type Plan = "FREE" | "PRO";

export interface PlanLimits {
  maxProducts: number;
  maxCashiers: number;
  exportReports: boolean;
  removeReceiptBranding: boolean;
}

/** Satu-satunya tempat ngatur isi paket Free dan Pro. */
export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  FREE: { maxProducts: 100, maxCashiers: 1, exportReports: false, removeReceiptBranding: false },
  PRO: {
    maxProducts: Number.POSITIVE_INFINITY,
    maxCashiers: Number.POSITIVE_INFINITY,
    exportReports: true,
    removeReceiptBranding: true,
  },
};

const DAY_MS = 86_400_000;
/** HP yang lagi offline tetap Pro selama ini setelah masa langganan habis. */
export const OFFLINE_GRACE_MS = 3 * DAY_MS;

export interface Entitlement {
  plan: Plan;
  /** Epoch ms. null = tanpa batas waktu. */
  expiresAt: number | null;
}

export const FREE_ENTITLEMENT: Entitlement = { plan: "FREE", expiresAt: null };

export function activePlan(e: Entitlement, now: number, graceMs = 0): Plan {
  if (e.plan !== "PRO") return "FREE";
  if (e.expiresAt === null) return "PRO";
  return now < e.expiresAt + graceMs ? "PRO" : "FREE";
}
