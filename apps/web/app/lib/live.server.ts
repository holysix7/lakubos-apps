import { PLAN_LIMITS } from "@lakubos/core";
import { type Store, storeHasDevice } from "./auth.server";
import { parseRange } from "./day-range";
import type { Db } from "./db.server";
import { parseListParams } from "./list-params";
import {
  listShifts,
  pageOfSales,
  parseDay,
  SALE_SORTABLE,
  salesSummary,
  salesTrend,
  storeToday,
} from "./reports.server";
import { getEntitlement } from "./subscription.server";

/** Dipakai loader halaman dan route /live, jadi bentuk datanya pasti sama. */
export async function loadDashboard(db: Db, store: Store, search: URLSearchParams) {
  const today = storeToday(store);
  const range = parseRange(search, today);
  const [summary, period, trend, shifts, hasDevice] = await Promise.all([
    salesSummary(db, store, today),
    salesSummary(db, store, range.from, range.to),
    salesTrend(db, store, range.from, range.to),
    listShifts(db, store.id),
    storeHasDevice(db, store.id),
  ]);
  return { today, summary, range, period, trend, shifts, hasDevice, offset: store.utcOffsetMinutes };
}
export type DashboardData = Awaited<ReturnType<typeof loadDashboard>>;

export async function loadSales(db: Db, store: Store, search: URLSearchParams) {
  const today = storeToday(store);
  const day = parseDay(search.get("day"), today);
  const list = parseListParams(search, SALE_SORTABLE);
  const [{ rows, info }, { plan }] = await Promise.all([
    pageOfSales(db, store, day, list),
    getEntitlement(db, store.id),
  ]);
  // Bentuk bakunya jadi kunci cache dan alamat /live, jadi URL yang beda tulisan tetap satu data.
  const query = new URLSearchParams({ day, page: String(info.page) });
  if (list.sort) {
    query.set("sort", list.sort);
    query.set("dir", list.desc ? "desc" : "asc");
  }
  return {
    day,
    isToday: day === today,
    query: query.toString(),
    sales: rows,
    info,
    canExport: PLAN_LIMITS[plan].exportReports,
    offset: store.utcOffsetMinutes,
  };
}
export type SalesData = Awaited<ReturnType<typeof loadSales>>;
