import { formatRupiah } from "@lakubos/core";
import { Link } from "react-router";
import type { ProductRow } from "~/lib/reports.server";
import { useServerSort } from "~/lib/use-server-sort";
import { imageUrl, ProductImage } from "../atoms/product-image";
import { type Column, DataTable } from "./data-table";

const COLUMNS: Array<Column<ProductRow>> = [
  {
    accessorKey: "name",
    header: "Produk",
    cell: ({ row: { original: product } }) => (
      <Link
        to={`/products/${product.id}`}
        className={`inline-flex items-center gap-3 underline underline-offset-4 ${product.active ? "" : "text-muted"}`}
      >
        <ProductImage src={imageUrl(product.imageId)} />
        {product.name}
        {!product.active && " (nonaktif)"}
      </Link>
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

export function ProductsTable({ products, empty }: { products: Array<ProductRow>; empty: string }) {
  const serverSort = useServerSort();
  return (
    <DataTable columns={COLUMNS} data={products} numeric={NUMERIC} empty={empty} serverSort={serverSort} />
  );
}
