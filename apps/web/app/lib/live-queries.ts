import { queryOptions } from "@tanstack/react-query";
import type { DashboardData, SalesData } from "./live.server";

const REFRESH_MS = 10_000;

async function fetchLive<T>(path: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(path, { signal, redirect: "manual" });
  if (res.type === "opaqueredirect") {
    // Satu-satunya redirect dari route /live adalah sesi yang sudah habis.
    window.location.assign("/login");
    throw new Error("Sesi habis");
  }
  if (!res.ok) throw new Error(`Gagal memuat data (${res.status})`);
  return res.json();
}

// ID toko masuk ke key supaya data tidak tertukar kalau browser yang sama login ke toko lain.
export const dashboardQuery = (storeId: string, query: string) =>
  queryOptions({
    queryKey: ["dashboard", storeId, query],
    queryFn: ({ signal }) => fetchLive<DashboardData>(`/live/dashboard?${query}`, signal),
    refetchInterval: REFRESH_MS,
  });

export const salesQuery = (storeId: string, query: string) =>
  queryOptions({
    queryKey: ["sales", storeId, query],
    queryFn: ({ signal }) => fetchLive<SalesData>(`/live/sales?${query}`, signal),
    // Transaksi hari yang sudah lewat jarang berubah, cukup disegarkan saat tab dibuka lagi.
    refetchInterval: ({ state }) => (state.data?.isToday ? REFRESH_MS : false),
  });
