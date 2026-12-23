import { formatNumber, formatRupiah } from "@lakubos/core";
import { useState } from "react";
import type { TrendDay } from "~/lib/reports.server";
import { Panel } from "../atoms/panel";
import { DayChart } from "../molecules/day-chart";
import { EmptyState } from "../molecules/empty-state";
import { TrendTable } from "./trend-table";

const METRICS = [
  { key: "revenue", label: "Omzet", format: formatRupiah },
  { key: "grossProfit", label: "Laba kotor", format: formatRupiah },
  { key: "transactions", label: "Transaksi", format: formatNumber },
] as const;
type Metric = (typeof METRICS)[number]["key"];

export function SalesTrend({ trend, totals }: { trend: Array<TrendDay>; totals: Record<Metric, number> }) {
  const [selected, setSelected] = useState<Metric>("revenue");
  const metric = METRICS.find(({ key }) => key === selected)!;
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        {METRICS.map(({ key, label, format }) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === selected}
            onClick={() => setSelected(key)}
            className={`cursor-pointer rounded-2xl border bg-surface p-4 text-left ${key === selected ? "border-ink ring-1 ring-ink" : "border-line hover:bg-paper"}`}
          >
            <span className="block text-muted">{label}</span>
            <span className="block font-bold text-2xl">{format(totals[key])}</span>
          </button>
        ))}
      </div>
      <Panel>
        {totals.transactions === 0 ? (
          <EmptyState>Belum ada penjualan di rentang tanggal ini.</EmptyState>
        ) : (
          <DayChart
            label={metric.label}
            format={metric.format}
            data={trend.map((row) => ({ day: row.day, value: row[selected] }))}
          />
        )}
      </Panel>
      {totals.transactions > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer py-2.5 font-medium">Lihat angka per tanggal</summary>
          <TrendTable trend={trend} />
        </details>
      )}
    </div>
  );
}
