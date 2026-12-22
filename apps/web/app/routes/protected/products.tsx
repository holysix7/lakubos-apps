import { PageTitle } from "~/components/atoms/heading";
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
      <PageTitle note="Tambah dan ubah produk dari HP kasir.">Produk</PageTitle>
      <ProductsTable products={loaderData.products} />
    </div>
  );
}
