import { pairRequest } from "@lakubos/schema";
import { pairDevice } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import type { Route } from "./+types/pair";

export async function action({ request }: Route.ActionArgs) {
  const body = pairRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Kode harus 8 huruf atau angka" }, { status: 400 });
  const paired = await pairDevice(getDb(), body.data.code, body.data.deviceName);
  if (!paired) return Response.json({ error: "Kode salah atau sudah kedaluwarsa" }, { status: 404 });
  return Response.json(paired);
}
