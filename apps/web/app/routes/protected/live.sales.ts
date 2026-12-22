import { storeContext } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { loadSales } from "~/lib/live.server";
import type { Route } from "./+types/live.sales";

export async function loader({ request, context }: Route.LoaderArgs) {
  const store = context.get(storeContext);
  const day = new URL(request.url).searchParams.get("day");
  return Response.json(await loadSales(getDb(), store, day), { headers: { "Cache-Control": "no-store" } });
}
