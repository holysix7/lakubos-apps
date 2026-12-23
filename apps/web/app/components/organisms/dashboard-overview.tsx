import { formatRupiah } from "@lakubos/core";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigation } from "react-router";
import { dashboardQuery } from "~/lib/live-queries";
import { SectionTitle } from "../atoms/heading";
import { Panel } from "../atoms/panel";
import { LiveStatus } from "../molecules/live-status";
import { RangeFilter } from "../molecules/range-filter";
import { SalesTrend } from "./sales-trend";
import { ShiftsTable } from "./shifts-table";
import { TopProducts } from "./top-products";

export function DashboardOverview({ storeId, query: params }: { storeId: string; query: string }) {
  const query = useQuery(dashboardQuery(storeId, params));
  const loading = useNavigation().location?.pathname === "/dashboard";
  if (!query.data) return null;
  const { today, summary, range, period, trend, shifts, offset, hasDevice } = query.data;
  return (
    <div className="grid grid-cols-1 gap-8">
      {!hasDevice && (
        <Panel>
          <p className="p-4">
            Belum ada HP kasir yang terhubung.{" "}
            <Link className="font-semibold underline" to="/devices">
              Hubungkan HP pertama
            </Link>
          </p>
        </Panel>
      )}
      <section aria-label="Hari ini">
        <h1 className="text-muted">Omzet hari ini</h1>
        <p className="font-extrabold text-5xl">{formatRupiah(summary.revenue)}</p>
        <p className="mt-2 mb-3">
          {summary.transactions} transaksi, {summary.items} barang laku, laba kotor{" "}
          {formatRupiah(summary.grossProfit)}
        </p>
        <LiveStatus query={query} offset={offset} />
      </section>
      <section aria-label="Penjualan per tanggal" className={loading ? "opacity-60" : ""}>
        <SectionTitle>Penjualan per tanggal</SectionTitle>
        <div className="grid grid-cols-1 gap-4">
          <RangeFilter range={range} today={today} />
          <SalesTrend trend={trend} totals={period} />
        </div>
        <div className="mt-8">
          <SectionTitle>Paling laris di rentang ini</SectionTitle>
          <TopProducts items={period.top} />
        </div>
      </section>
      <section>
        <SectionTitle>Shift terakhir</SectionTitle>
        <ShiftsTable shifts={shifts} offset={offset} />
      </section>
    </div>
  );
}
