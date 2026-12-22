import { syncRequest } from "@lakubos/schema";
import { requireDevice } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { applyEvents } from "~/lib/sync.server";
import type { Route } from "./+types/api.sync";

export async function action({ request }: Route.ActionArgs) {
  const db = getDb();
  const device = requireDevice(db, request);
  const body = syncRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Format sync tidak dikenali" }, { status: 400 });
  return Response.json(applyEvents(db, device, body.data.events));
}
