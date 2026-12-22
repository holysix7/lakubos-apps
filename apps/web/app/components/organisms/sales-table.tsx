import { formatRupiah } from "@lakubos/core";
import { useMemo } from "react";
import { localTime } from "~/lib/local-time";
import type { SaleRow } from "~/lib/reports.server";
import { type Column, DataTable } from "./data-table";

type Row = SaleRow & { offset: number };

const COLUMNS: Column<Row>[] = [
  { accessorKey: "number", header: "Nomor" },
  {
    accessorKey: "created_at",
    header: "Waktu",
    cell: ({ row }) => localTime(row.original.created_at, row.original.offset),
  },
  { accessorKey: "cashier_name", header: "Kasir" },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) =>
      row.original.status === "PAID" ? (
        "Lunas"
      ) : (
        <span className="text-danger">Batal: {row.original.void_reason}</span>
      ),
  },
  {
    accessorKey: "total",
    header: "Total",
    cell: ({ row }) => (
      <span className={row.original.status === "VOID" ? "line-through" : ""}>
        {formatRupiah(row.original.total)}
      </span>
    ),
  },
];
const NUMERIC = ["total"];

export function SalesTable({ sales, offset }: { sales: SaleRow[]; offset: number }) {
  // TanStack Table butuh referensi data yang stabil antar render.
  const data = useMemo(() => sales.map((sale) => ({ ...sale, offset })), [sales, offset]);
  return (
    <DataTable columns={COLUMNS} data={data} numeric={NUMERIC} empty="Tidak ada transaksi di tanggal ini." />
  );
}
