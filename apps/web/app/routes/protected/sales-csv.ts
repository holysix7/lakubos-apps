import { PLAN_LIMITS } from "@lakubos/core";
import { storeContext } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { listSales, parseDay, salesCsv, storeToday } from "~/lib/reports.server";
import { getEntitlement } from "~/lib/subscription.server";
import type { Route } from "./+types/sales-csv";

export async function loader({ request, context }: Route.LoaderArgs) {
  const store = context.get(storeContext);
  const db = getDb();
  const { plan } = await getEntitlement(db, store.id);
  if (!PLAN_LIMITS[plan].exportReports) {
    throw new Response("Export laporan cuma ada di Lakubos Pro", { status: 403 });
  }
  const day = parseDay(new URL(request.url).searchParams.get("day"), storeToday(store));
  return new Response(salesCsv(await listSales(db, store, day)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lakubos-${day}.csv"`,
    },
  });
}
