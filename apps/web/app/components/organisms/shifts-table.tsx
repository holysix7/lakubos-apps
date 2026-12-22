import { formatRupiah } from "@lakubos/core";
import { useMemo } from "react";
import { localTime } from "~/lib/local-time";
import type { ShiftRow } from "~/lib/reports.server";
import { type Column, DataTable } from "./data-table";

type Row = ShiftRow & { offset: number };

const COLUMNS: Column<Row>[] = [
  { accessorKey: "cashier_name", header: "Kasir" },
  {
    accessorKey: "opened_at",
    header: "Buka",
    cell: ({ row }) => localTime(row.original.opened_at, row.original.offset),
  },
  {
    accessorKey: "closed_at",
    header: "Tutup",
    cell: ({ row }) =>
      row.original.closed_at ? localTime(row.original.closed_at, row.original.offset) : "Masih buka",
  },
  {
    accessorKey: "difference",
    header: "Selisih kas",
    cell: ({ row: { original } }) => (
      <span className={original.difference ? "font-semibold text-danger" : ""}>
        {original.difference === null ? "–" : formatRupiah(original.difference)}
      </span>
    ),
  },
  { accessorKey: "note", header: "Catatan", enableSorting: false },
];
const NUMERIC = ["difference"];

export function ShiftsTable({ shifts, offset }: { shifts: ShiftRow[]; offset: number }) {
  // TanStack Table butuh referensi data yang stabil antar render.
  const data = useMemo(() => shifts.map((shift) => ({ ...shift, offset })), [shifts, offset]);
  return (
    <DataTable
      columns={COLUMNS}
      data={data}
      numeric={NUMERIC}
      empty="Shift muncul di sini setelah HP kasir sync."
    />
  );
}
