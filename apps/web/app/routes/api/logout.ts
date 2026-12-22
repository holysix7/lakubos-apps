import { eq } from "drizzle-orm";
import { requireDevice } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { devices } from "~/lib/schema.server";
import type { Route } from "./+types/logout";

/** HP keluar dari warung. Tokennya langsung tidak berlaku. */
export async function action({ request }: Route.ActionArgs) {
  const db = getDb();
  const device = await requireDevice(db, request);
  await db.delete(devices).where(eq(devices.id, device.id));
  return Response.json({ ok: true });
}
