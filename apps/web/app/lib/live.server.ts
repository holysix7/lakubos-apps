import { PLAN_LIMITS } from "@lakubos/core";
import { type Store, storeHasDevice } from "./auth.server";
import type { Db } from "./db.server";
import { dailySummary, listSales, listShifts, parseDay, storeToday } from "./reports.server";
import { getEntitlement } from "./subscription.server";

/** Dipakai loader halaman dan route /live, jadi bentuk datanya pasti sama. */
export async function loadDashboard(db: Db, store: Store) {
  const [summary, shifts, hasDevice] = await Promise.all([
    dailySummary(db, store, storeToday(store)),
    listShifts(db, store.id),
    storeHasDevice(db, store.id),
  ]);
  return { summary, shifts, hasDevice, offset: store.utcOffsetMinutes };
}
export type DashboardData = Awaited<ReturnType<typeof loadDashboard>>;

export async function loadSales(db: Db, store: Store, requestedDay: string | null) {
  const today = storeToday(store);
  const day = parseDay(requestedDay, today);
  const [sales, { plan }] = await Promise.all([listSales(db, store, day), getEntitlement(db, store.id)]);
  return {
    day,
    isToday: day === today,
    sales,
    canExport: PLAN_LIMITS[plan].exportReports,
    offset: store.utcOffsetMinutes,
  };
}
export type SalesData = Awaited<ReturnType<typeof loadSales>>;
