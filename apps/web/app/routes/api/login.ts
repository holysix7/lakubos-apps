import { loginRequest } from "@lakubos/schema";
import { getDb } from "~/lib/db.server";
import { loginStaff } from "~/lib/staff.server";
import type { Route } from "./+types/login";

export async function action({ request }: Route.ActionArgs) {
  const body = loginRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return Response.json({ error: body.error.issues[0]?.message ?? "Data belum lengkap" }, { status: 400 });
  }
  const token = /^Bearer (.+)$/.exec(request.headers.get("Authorization") ?? "")?.[1] ?? null;
  return Response.json(await loginStaff(getDb(), body.data, token));
}
