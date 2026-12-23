import { formatRupiah } from "@lakubos/core";
import { useMemo } from "react";
import { Link } from "react-router";
import { dayText } from "~/lib/day-range";
import type { TrendDay } from "~/lib/reports.server";
import { type Column, DataTable } from "./data-table";

type Row = TrendDay & { id: string };

const COLUMNS: Array<Column<Row>> = [
  {
    accessorKey: "day",
    header: "Tanggal",
    cell: ({ row }) => (
      <Link className="underline underline-offset-4" to={`/sales?day=${row.original.day}`}>
        {dayText(row.original.day)}
      </Link>
    ),
  },
  { accessorKey: "revenue", header: "Omzet", cell: ({ row }) => formatRupiah(row.original.revenue) },
  {
    accessorKey: "grossProfit",
    header: "Laba kotor",
    cell: ({ row }) => formatRupiah(row.original.grossProfit),
  },
  { accessorKey: "transactions", header: "Transaksi" },
];
const NUMERIC = ["revenue", "grossProfit", "transactions"];

export function TrendTable({ trend }: { trend: Array<TrendDay> }) {
  // TanStack Table butuh referensi data yang stabil antar render.
  const data = useMemo(() => trend.map((row) => ({ ...row, id: row.day })).reverse(), [trend]);
  return <DataTable columns={COLUMNS} data={data} numeric={NUMERIC} empty="Belum ada data." />;
}
