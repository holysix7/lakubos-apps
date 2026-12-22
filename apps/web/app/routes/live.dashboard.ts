import { requireStore } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { loadDashboard } from "~/lib/live.server";
import type { Route } from "./+types/live.dashboard";

export async function loader({ request }: Route.LoaderArgs) {
  const store = await requireStore(request);
  return Response.json(loadDashboard(getDb(), store), { headers: { "Cache-Control": "no-store" } });
}
