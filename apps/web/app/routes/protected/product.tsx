import { data, redirect } from "react-router";
import { z } from "zod";
import { PageTitle } from "~/components/atoms/heading";
import { FormError } from "~/components/molecules/field";
import { ProductForm } from "~/components/organisms/product-form";
import { StockForm } from "~/components/organisms/stock-form";
import { storeContext } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import {
  compressImage,
  ImageError,
  MAX_UPLOAD_BYTES,
  readLimited,
  setProductImage,
} from "~/lib/images.server";
import { changeStock, getProduct, ProductError, saveProduct } from "~/lib/products.server";
import type { Route } from "./+types/product";

export const meta: Route.MetaFunction = () => [{ title: "Produk | Lakubos" }];

function productId(value: string): string | null {
  if (value === "new") return null;
  const id = z.uuid().safeParse(value).data;
  if (!id) throw data("Produk tidak ditemukan", { status: 404 });
  return id;
}

export async function loader({ context, params }: Route.LoaderArgs) {
  const id = productId(params.id);
  if (!id) return { product: null };
  const product = await getProduct(getDb(), context.get(storeContext).id, id);
  if (!product) throw data("Produk tidak ditemukan", { status: 404 });
  return { product };
}

const rupiah = z.coerce.number("Harga harus berupa angka").int("Harga harus angka bulat").min(0).max(1e12);
const quantity = z.coerce.number("Jumlah harus berupa angka").int("Jumlah harus angka bulat").max(1e6);

const input = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("save"),
    name: z.string().trim().min(1, "Nama produk wajib diisi").max(120),
    sku: z.string().trim().max(64),
    cost: rupiah,
    price: rupiah.min(1, "Harga jual wajib diisi"),
    status: z.enum(["active", "inactive"]).default("active"),
    stock: quantity.min(0, "Stok awal tidak boleh minus").default(0),
  }),
  z.object({
    intent: z.literal("stock"),
    direction: z.enum(["in", "out"]),
    qty: quantity.min(1, "Jumlah minimal 1"),
    note: z.string().trim().max(200),
  }),
]);

export async function action({ request, context, params }: Route.ActionArgs) {
  const { id: storeId } = context.get(storeContext);
  const id = productId(params.id);
  try {
    const form = await (await readLimited(request, MAX_UPLOAD_BYTES + 64 * 1024)).formData();
    const photo = form.get("photo");
    const removePhoto = form.get("removePhoto") === "1";
    const parsed = input.safeParse(Object.fromEntries(form));
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Data belum lengkap" };
    const values = parsed.data;
    if (values.intent === "stock") {
      if (!id) return { error: "Simpan produknya dulu" };
      await changeStock(
        getDb(),
        storeId,
        id,
        values.direction === "in" ? values.qty : -values.qty,
        values.note,
      );
      return { stockSaved: true };
    }
    const { name, sku, cost, price, status, stock } = values;
    const product = { name, sku: sku || null, cost, price, active: status === "active" };
    // Fotonya dicek dulu, supaya produk tidak terlanjur tersimpan kalau fotonya rusak.
    const image =
      photo instanceof File && photo.size > 0
        ? await compressImage(storeId, Buffer.from(await photo.arrayBuffer()))
        : null;
    const savedId = await saveProduct(getDb(), storeId, id, product, stock);
    if (image || removePhoto) await setProductImage(getDb(), storeId, savedId, image);
  } catch (error) {
    if (error instanceof ProductError || error instanceof ImageError) return { error: error.message };
    throw error;
  }
  throw redirect("/products");
}

export default function Product({ loaderData: { product }, actionData }: Route.ComponentProps) {
  return (
    <div className="grid gap-6">
      <PageTitle>{product ? product.name : "Tambah produk"}</PageTitle>
      <FormError message={actionData && "error" in actionData ? actionData.error : undefined} />
      <div className="grid items-start gap-6 md:grid-cols-2">
        <ProductForm key={product?.id ?? "new"} product={product} />
        {product && (
          <StockForm
            // Dikosongkan lagi setelah stok berubah.
            key={product.stock}
            stock={product.stock}
            saved={actionData !== undefined && "stockSaved" in actionData}
          />
        )}
      </div>
    </div>
  );
}
