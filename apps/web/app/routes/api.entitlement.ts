import { requireDevice } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { getEntitlement } from "~/lib/subscription.server";
import type { Route } from "./+types/api.entitlement";

export function loader({ request }: Route.LoaderArgs) {
  const db = getDb();
  return Response.json(getEntitlement(db, requireDevice(db, request).storeId));
}
