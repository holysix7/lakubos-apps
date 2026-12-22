import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import type { Db } from "./db.server";
import { createLimiter } from "./rate-limit.server";
import { productImages, products } from "./schema.server";

/** Pesannya aman ditampilkan ke pengguna. */
export class ImageError extends Error {}

/** Batas kiriman. HP dan browser sudah mengecilkan fotonya dulu, jadi normalnya jauh di bawah ini. */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
/** Menahan file kecil yang mekar jadi raksasa saat dibuka. */
const MAX_PIXELS = 25_000_000;
const SIDE = 512;
const TARGET_BYTES = 100 * 1024;

// Cuma tiga format ini yang boleh dibuka. SVG, PDF, GIF, dan lainnya ditolak sebelum diproses.
sharp.block({ operation: ["VipsForeignLoad"] });
sharp.unblock({ operation: ["VipsForeignLoadJpeg", "VipsForeignLoadPng", "VipsForeignLoadWebp"] });
sharp.cache(false);

const uploads = createLimiter(200);

/**
 * Gambar selalu dibuat ulang, tidak pernah disimpan apa adanya.
 * Metadata seperti lokasi GPS dan isi selipan di file ikut hilang.
 */
export async function compressImage(storeId: string, input: Buffer): Promise<Buffer> {
  if (uploads.locked(storeId)) throw new ImageError("Terlalu banyak foto dikirim. Coba lagi 15 menit lagi.");
  uploads.fail(storeId);
  if (input.length > MAX_UPLOAD_BYTES) throw new ImageError("Ukuran foto maksimal 8 MB");
  try {
    const pixels = await sharp(input, { limitInputPixels: MAX_PIXELS, failOn: "error" })
      .autoOrient()
      .resize(SIDE, SIDE, { fit: "inside", withoutEnlargement: true })
      .toColourspace("srgb")
      .png({ compressionLevel: 0 })
      .toBuffer();
    let output = await sharp(pixels).webp({ quality: 75 }).toBuffer();
    if (output.length > TARGET_BYTES) output = await sharp(pixels).webp({ quality: 40 }).toBuffer();
    return output;
  } catch {
    throw new ImageError("Foto tidak bisa dibaca. Pakai file JPG, PNG, atau WebP.");
  }
}

/** `data` harus hasil compressImage. null = hapus foto. */
export async function setProductImage(
  db: Db,
  storeId: string,
  productId: string,
  data: Buffer | null,
): Promise<string | null> {
  const [product] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.storeId, storeId), eq(products.id, productId)));
  if (!product) throw new ImageError("Produk tidak ditemukan");
  if (!data) {
    await db
      .delete(productImages)
      .where(and(eq(productImages.storeId, storeId), eq(productImages.productId, productId)));
    return null;
  }
  const id = randomUUID();
  await db
    .insert(productImages)
    .values({ storeId, productId, id, data })
    .onConflictDoUpdate({ target: [productImages.storeId, productImages.productId], set: { id, data } });
  return id;
}

/** Selalu dicari bersama ID tokonya, jadi foto toko lain tidak bisa dibuka walau ID-nya bocor. */
export async function imageResponse(db: Db, storeId: string, id: string): Promise<Response> {
  const valid = /^[0-9a-f-]{36}$/.test(id);
  const [image] = valid
    ? await db
        .select({ data: productImages.data })
        .from(productImages)
        .where(and(eq(productImages.storeId, storeId), eq(productImages.id, id)))
    : [];
  if (!image) return new Response("Foto tidak ditemukan", { status: 404 });
  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

/** Baca kiriman sambil dihitung. Berhenti begitu lewat batas, jadi memori server tidak bisa dihabiskan. */
export async function readLimited(request: Request, maxBytes: number): Promise<Request> {
  const chunks: Array<Uint8Array> = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw new ImageError("Ukuran foto maksimal 8 MB");
    }
    chunks.push(value);
  }
  const headers = { "Content-Type": request.headers.get("Content-Type") ?? "" };
  return new Request(request.url, { method: "POST", headers, body: Buffer.concat(chunks) });
}
