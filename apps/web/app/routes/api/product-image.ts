import { productImageRequest } from "@lakubos/schema";
import { z } from "zod";
import { requireDevice } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import {
  compressImage,
  ImageError,
  MAX_UPLOAD_BYTES,
  readLimited,
  setProductImage,
} from "~/lib/images.server";
import type { Route } from "./+types/product-image";

export async function action({ request, params }: Route.ActionArgs) {
  const db = getDb();
  const { storeId } = await requireDevice(db, request);
  try {
    // Base64 sepertiga lebih besar dari file aslinya.
    const limited = await readLimited(request, Math.ceil((MAX_UPLOAD_BYTES * 4) / 3) + 1024);
    const body = productImageRequest.safeParse(await limited.json().catch(() => null));
    const id = z.uuid().safeParse(params.id);
    if (!body.success || !id.success) throw new ImageError("Foto tidak bisa dibaca");
    const { image } = body.data;
    const data = image ? await compressImage(storeId, Buffer.from(image, "base64")) : null;
    return Response.json({ imageId: await setProductImage(db, storeId, id.data, data) });
  } catch (error) {
    if (error instanceof ImageError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
