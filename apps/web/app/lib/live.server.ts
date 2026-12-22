import { PLAN_LIMITS } from "@lakubos/core";
import { type Store, storeHasDevice } from "./auth.server";
import type { Db } from "./db.server";
import { dailySummary, listSales, listShifts, parseDay, storeToday } from "./reports.server";
import { getEntitlement } from "./subscription.server";

/** Dipakai loader halaman dan route /live, jadi bentuk datanya pasti sama. */
export function loadDashboard(db: Db, store: Store) {
  return {
    summary: dailySummary(db, store, storeToday(store)),
    shifts: listShifts(db, store.id),
    hasDevice: storeHasDevice(db, store.id),
    offset: store.utc_offset_minutes,
  };
}
export type DashboardData = ReturnType<typeof loadDashboard>;

export function loadSales(db: Db, store: Store, requestedDay: string | null) {
  const today = storeToday(store);
  const day = parseDay(requestedDay, today);
  return {
    day,
    isToday: day === today,
    sales: listSales(db, store, day),
    canExport: PLAN_LIMITS[getEntitlement(db, store.id).plan].exportReports,
    offset: store.utc_offset_minutes,
  };
}
export type SalesData = ReturnType<typeof loadSales>;
