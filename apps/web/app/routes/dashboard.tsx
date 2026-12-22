import { HydrationBoundary } from "@tanstack/react-query";
import { DashboardOverview } from "~/components/organisms/dashboard-overview";
import { requireStore } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { loadDashboard } from "~/lib/live.server";
import { dashboardQuery } from "~/lib/live-queries";
import { dehydrateData } from "~/lib/query-client";
import type { Route } from "./+types/dashboard";

export const meta: Route.MetaFunction = () => [{ title: "Ringkasan | Lakubos" }];

export async function loader({ request }: Route.LoaderArgs) {
  const store = await requireStore(request);
  const state = dehydrateData(dashboardQuery(store.id).queryKey, loadDashboard(getDb(), store));
  return { storeId: store.id, state };
}

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  return (
    <HydrationBoundary state={loaderData.state}>
      <DashboardOverview storeId={loaderData.storeId} />
    </HydrationBoundary>
  );
}
