import { requireDevice } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { getEntitlement } from "~/lib/subscription.server";
import type { Route } from "./+types/entitlement";

export async function loader({ request }: Route.LoaderArgs) {
  const db = getDb();
  const device = await requireDevice(db, request);
  return Response.json(await getEntitlement(db, device.storeId));
}
