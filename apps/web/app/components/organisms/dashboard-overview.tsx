import { formatRupiah } from "@lakubos/core";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { dashboardQuery } from "~/lib/live-queries";
import { SectionTitle } from "../atoms/heading";
import { Panel } from "../atoms/panel";
import { LiveStatus } from "../molecules/live-status";
import { ShiftsTable } from "./shifts-table";
import { TopProducts } from "./top-products";

export function DashboardOverview({ storeId }: { storeId: string }) {
  const query = useQuery(dashboardQuery(storeId));
  if (!query.data) return null;
  const { summary, shifts, offset, hasDevice } = query.data;
  return (
    <div className="grid gap-8">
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
      <section>
        <h1 className="text-muted">Omzet hari ini</h1>
        <p className="font-extrabold text-5xl tabular-nums">{formatRupiah(summary.revenue)}</p>
        <p className="mt-2 mb-3">
          {summary.transactions} transaksi, {summary.items} barang laku, laba kotor{" "}
          {formatRupiah(summary.grossProfit)}
        </p>
        <LiveStatus query={query} offset={offset} />
      </section>
      <section>
        <SectionTitle>Paling laris hari ini</SectionTitle>
        <TopProducts items={summary.top} />
      </section>
      <section>
        <SectionTitle>Shift terakhir</SectionTitle>
        <ShiftsTable shifts={shifts} offset={offset} />
      </section>
    </div>
  );
}
