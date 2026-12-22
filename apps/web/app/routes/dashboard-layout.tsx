import { Outlet } from "react-router";
import { DashboardTemplate } from "~/components/templates/dashboard-template";
import { requireStore } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { getEntitlement } from "~/lib/subscription.server";
import type { Route } from "./+types/dashboard-layout";

export async function loader({ request }: Route.LoaderArgs) {
  const store = await requireStore(request);
  return { storeName: store.name, plan: getEntitlement(getDb(), store.id).plan };
}

export default function DashboardLayout({ loaderData }: Route.ComponentProps) {
  return (
    <DashboardTemplate {...loaderData}>
      <Outlet />
    </DashboardTemplate>
  );
}
