import { HydrationBoundary } from "@tanstack/react-query";
import { DashboardOverview } from "~/components/organisms/dashboard-overview";
import { storeContext } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { loadDashboard } from "~/lib/live.server";
import { dashboardQuery } from "~/lib/live-queries";
import { dehydrateData } from "~/lib/query-client";
import type { Route } from "./+types/dashboard";

export const meta: Route.MetaFunction = () => [{ title: "Ringkasan | Lakubos" }];

export async function loader({ request, context }: Route.LoaderArgs) {
  const store = context.get(storeContext);
  const data = await loadDashboard(getDb(), store, new URL(request.url).searchParams);
  const { query } = data.range;
  return { storeId: store.id, query, state: dehydrateData(dashboardQuery(store.id, query).queryKey, data) };
}

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  return (
    <HydrationBoundary state={loaderData.state}>
      <DashboardOverview storeId={loaderData.storeId} query={loaderData.query} />
    </HydrationBoundary>
  );
}
