import { requireDevice } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { imageResponse } from "~/lib/images.server";
import type { Route } from "./+types/image";

export async function loader({ request, params }: Route.LoaderArgs) {
  const db = getDb();
  const { storeId } = await requireDevice(db, request);
  return imageResponse(db, storeId, params.id);
}
