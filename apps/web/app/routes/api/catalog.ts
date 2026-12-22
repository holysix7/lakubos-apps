import { z } from "zod";
import { requireDevice } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { getCatalogPage } from "~/lib/products.server";
import type { Route } from "./+types/catalog";

export async function loader({ request }: Route.LoaderArgs) {
  const db = getDb();
  const { storeId } = await requireDevice(db, request);
  const after = z.uuid().nullable().safeParse(new URL(request.url).searchParams.get("after"));
  if (!after.success) return Response.json({ error: "Halaman katalog tidak valid" }, { status: 400 });
  return Response.json(await getCatalogPage(db, storeId, after.data), {
    headers: { "Cache-Control": "no-store" },
  });
}
