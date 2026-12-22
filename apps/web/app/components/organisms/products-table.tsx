import { formatRupiah } from "@lakubos/core";
import type { ProductRow } from "~/lib/reports.server";
import { type Column, DataTable } from "./data-table";

const COLUMNS: Array<Column<ProductRow>> = [
  {
    accessorKey: "name",
    header: "Produk",
    cell: ({ row }) =>
      row.original.active ? (
        row.original.name
      ) : (
        <span className="text-muted">{row.original.name} (nonaktif)</span>
      ),
  },
  { accessorKey: "sku", header: "SKU" },
  { accessorKey: "cost", header: "Modal", cell: ({ row }) => formatRupiah(row.original.cost) },
  { accessorKey: "price", header: "Harga jual", cell: ({ row }) => formatRupiah(row.original.price) },
  {
    accessorKey: "stock",
    header: "Stok",
    cell: ({ row }) => (
      <span className={row.original.active && row.original.stock <= 0 ? "font-semibold text-danger" : ""}>
        {row.original.stock}
      </span>
    ),
  },
];
const NUMERIC = ["cost", "price", "stock"];

export function ProductsTable({ products }: { products: Array<ProductRow> }) {
  return (
    <DataTable
      columns={COLUMNS}
      data={products}
      numeric={NUMERIC}
      empty="Produk muncul di sini setelah HP kasir sync."
    />
  );
}
