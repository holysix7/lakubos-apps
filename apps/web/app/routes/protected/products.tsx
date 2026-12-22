import { Link } from "react-router";
import { buttonClass } from "~/components/atoms/button";
import { PageTitle } from "~/components/atoms/heading";
import { Icon } from "~/components/atoms/icon";
import { ProductsTable } from "~/components/organisms/products-table";
import { storeContext } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { listProducts } from "~/lib/reports.server";
import type { Route } from "./+types/products";

export const meta: Route.MetaFunction = () => [{ title: "Produk | Lakubos" }];

export async function loader({ context }: Route.LoaderArgs) {
  const store = context.get(storeContext);
  return { products: await listProducts(getDb(), store.id) };
}

export default function Products({ loaderData }: Route.ComponentProps) {
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageTitle note="Perubahan sampai ke HP kasir saat HP online.">Produk</PageTitle>
        <Link to="/products/new" className={buttonClass("primary")}>
          <Icon name="add" />
          Tambah produk
        </Link>
      </div>
      <ProductsTable products={loaderData.products} />
    </div>
  );
}
