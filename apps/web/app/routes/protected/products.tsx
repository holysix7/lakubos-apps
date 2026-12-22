import { Link } from "react-router";
import { buttonClass } from "~/components/atoms/button";
import { PageTitle } from "~/components/atoms/heading";
import { Icon } from "~/components/atoms/icon";
import { Pagination } from "~/components/molecules/pagination";
import { ProductSearch } from "~/components/molecules/product-search";
import { ProductsTable } from "~/components/organisms/products-table";
import { storeContext } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { parseListParams } from "~/lib/list-params";
import { PRODUCT_SORTABLE, pageOfProducts } from "~/lib/reports.server";
import type { Route } from "./+types/products";

export const meta: Route.MetaFunction = () => [{ title: "Produk | Lakubos" }];

export async function loader({ request, context }: Route.LoaderArgs) {
  const params = new URL(request.url).searchParams;
  const search = (params.get("q") ?? "").trim().slice(0, 120);
  const list = parseListParams(params, PRODUCT_SORTABLE);
  return { search, ...(await pageOfProducts(getDb(), context.get(storeContext).id, search, list)) };
}

export default function Products({ loaderData: { search, rows, info } }: Route.ComponentProps) {
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageTitle note="Perubahan sampai ke HP kasir saat HP online.">Produk</PageTitle>
        <Link to="/products/new" className={buttonClass("primary")}>
          <Icon name="add" />
          Tambah produk
        </Link>
      </div>
      <ProductSearch value={search} />
      <ProductsTable
        products={rows}
        empty={search ? "Produk tidak ketemu." : "Belum ada produk. Tambah dari sini atau dari HP kasir."}
      />
      <Pagination {...info} />
    </div>
  );
}
