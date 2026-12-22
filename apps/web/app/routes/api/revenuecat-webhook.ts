import { safeEqual } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { applyRevenueCatEvent, revenueCatWebhook } from "~/lib/subscription.server";
import type { Route } from "./+types/revenuecat-webhook";

export async function action({ request }: Route.ActionArgs) {
  const secret = process.env.REVENUECAT_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "Webhook belum dikonfigurasi" }, { status: 503 });
  if (!safeEqual(request.headers.get("Authorization") ?? "", secret)) {
    return Response.json({ error: "Tidak diizinkan" }, { status: 401 });
  }
  const body = revenueCatWebhook.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Payload tidak dikenali" }, { status: 400 });
  return Response.json({ result: await applyRevenueCatEvent(getDb(), body.data.event) });
}
