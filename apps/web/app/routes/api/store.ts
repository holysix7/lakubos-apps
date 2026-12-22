import type { StoreResponse } from "@lakubos/schema";
import { requireDevice } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { getCatalogVersion } from "~/lib/products.server";
import { storeSnapshot } from "~/lib/staff.server";
import type { Route } from "./+types/store";

export async function loader({ request }: Route.LoaderArgs) {
  const db = getDb();
  const { storeId } = await requireDevice(db, request);
  const [snapshot, catalogVersion] = await Promise.all([
    storeSnapshot(db, storeId),
    getCatalogVersion(db, storeId),
  ]);
  const body: StoreResponse = { ...snapshot, catalogVersion };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
