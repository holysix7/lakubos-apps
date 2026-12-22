import { HydrationBoundary } from "@tanstack/react-query";
import { DashboardOverview } from "~/components/organisms/dashboard-overview";
import { storeContext } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { loadDashboard } from "~/lib/live.server";
import { dashboardQuery } from "~/lib/live-queries";
import { dehydrateData } from "~/lib/query-client";
import type { Route } from "./+types/dashboard";

export const meta: Route.MetaFunction = () => [{ title: "Ringkasan | Lakubos" }];

export async function loader({ context }: Route.LoaderArgs) {
  const store = context.get(storeContext);
  const state = dehydrateData(dashboardQuery(store.id).queryKey, await loadDashboard(getDb(), store));
  return { storeId: store.id, state };
}

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  return (
    <HydrationBoundary state={loaderData.state}>
      <DashboardOverview storeId={loaderData.storeId} />
    </HydrationBoundary>
  );
}
