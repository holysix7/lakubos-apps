import { requireDevice } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { storeSnapshot } from "~/lib/staff.server";
import type { Route } from "./+types/store";

export async function loader({ request }: Route.LoaderArgs) {
  const db = getDb();
  const device = await requireDevice(db, request);
  return Response.json(await storeSnapshot(db, device.storeId), { headers: { "Cache-Control": "no-store" } });
}
