import { requireStore } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { loadSales } from "~/lib/live.server";
import type { Route } from "./+types/live.sales";

export async function loader({ request }: Route.LoaderArgs) {
  const store = await requireStore(request);
  const day = new URL(request.url).searchParams.get("day");
  return Response.json(loadSales(getDb(), store, day), { headers: { "Cache-Control": "no-store" } });
}
