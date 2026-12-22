import { HydrationBoundary } from "@tanstack/react-query";
import { SalesOverview } from "~/components/organisms/sales-overview";
import { storeContext } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { loadSales } from "~/lib/live.server";
import { salesQuery } from "~/lib/live-queries";
import { dehydrateData } from "~/lib/query-client";
import type { Route } from "./+types/sales";

export const meta: Route.MetaFunction = () => [{ title: "Transaksi | Lakubos" }];

export async function loader({ request, context }: Route.LoaderArgs) {
  const store = context.get(storeContext);
  const data = await loadSales(getDb(), store, new URL(request.url).searchParams.get("day"));
  const state = dehydrateData(salesQuery(store.id, data.day).queryKey, data);
  return { storeId: store.id, day: data.day, state };
}

export default function Sales({ loaderData }: Route.ComponentProps) {
  return (
    <HydrationBoundary state={loaderData.state}>
      <SalesOverview storeId={loaderData.storeId} day={loaderData.day} />
    </HydrationBoundary>
  );
}
