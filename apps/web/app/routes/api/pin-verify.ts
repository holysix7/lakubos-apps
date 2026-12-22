import { verifyPinRequest } from "@lakubos/schema";
import { requireDevice } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { verifyStaffPin } from "~/lib/staff.server";
import type { Route } from "./+types/pin-verify";

export async function action({ request }: Route.ActionArgs) {
  const db = getDb();
  const { storeId } = await requireDevice(db, request);
  const body = verifyPinRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "PIN harus 6 angka" }, { status: 400 });
  return Response.json(await verifyStaffPin(db, storeId, body.data.staffId, body.data.pin));
}
