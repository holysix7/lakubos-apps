import { storeContext } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { loadDashboard } from "~/lib/live.server";
import type { Route } from "./+types/live.dashboard";

export async function loader({ request, context }: Route.LoaderArgs) {
  const store = context.get(storeContext);
  const { searchParams } = new URL(request.url);
  return Response.json(await loadDashboard(getDb(), store, searchParams), {
    headers: { "Cache-Control": "no-store" },
  });
}
