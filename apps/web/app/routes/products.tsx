import { PageTitle } from "~/components/atoms/heading";
import { ProductsTable } from "~/components/organisms/products-table";
import { requireStore } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { listProducts } from "~/lib/reports.server";
import type { Route } from "./+types/products";

export const meta: Route.MetaFunction = () => [{ title: "Produk | Lakubos" }];

export async function loader({ request }: Route.LoaderArgs) {
  const store = await requireStore(request);
  return { products: listProducts(getDb(), store.id) };
}

export default function Products({ loaderData }: Route.ComponentProps) {
  return (
    <div className="grid gap-4">
      <PageTitle note="Tambah dan ubah produk dari HP kasir.">Produk</PageTitle>
      <ProductsTable products={loaderData.products} />
    </div>
  );
}
