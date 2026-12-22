import { storeContext } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { loadDashboard } from "~/lib/live.server";
import type { Route } from "./+types/live.dashboard";

export function loader({ context }: Route.LoaderArgs) {
  const store = context.get(storeContext);
  return Response.json(loadDashboard(getDb(), store), { headers: { "Cache-Control": "no-store" } });
}
