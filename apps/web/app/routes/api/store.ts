import type { StoreResponse } from "@lakubos/schema";
import { requireDevice } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { getCatalog } from "~/lib/products.server";
import { storeSnapshot } from "~/lib/staff.server";
import type { Route } from "./+types/store";

export async function loader({ request }: Route.LoaderArgs) {
  const db = getDb();
  const { storeId } = await requireDevice(db, request);
  const [snapshot, catalog] = await Promise.all([
    storeSnapshot(db, storeId),
    getCatalog(db, storeId, new URL(request.url).searchParams.get("catalog")),
  ]);
  const body: StoreResponse = { ...snapshot, catalog };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
