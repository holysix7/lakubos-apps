import { Form, useNavigation } from "react-router";
import type { ProductRow } from "~/lib/reports.server";
import { Button } from "../atoms/button";
import { imageUrl } from "../atoms/product-image";
import { Field, SelectField } from "../molecules/field";
import { PhotoField } from "../molecules/photo-field";

const NUMBER = { type: "number", inputMode: "numeric", min: 0, step: 1 } as const;

export function ProductForm({ product }: { product: ProductRow | null }) {
  const busy = useNavigation().state !== "idle";
  return (
    <Form
      method="post"
      encType="multipart/form-data"
      className="grid gap-4"
      onSubmit={(event) => {
        const form = new FormData(event.currentTarget);
        const loss = Number(form.get("price")) < Number(form.get("cost"));
        if (loss && !window.confirm("Harga jual di bawah modal. Tetap simpan?")) event.preventDefault();
      }}
    >
      <input type="hidden" name="intent" value="save" />
      <PhotoField current={imageUrl(product?.imageId ?? null)} />
      <Field label="Nama produk" name="name" defaultValue={product?.name} maxLength={120} required />
      <Field
        label="SKU atau barcode (boleh kosong)"
        name="sku"
        defaultValue={product?.sku ?? ""}
        maxLength={64}
        autoComplete="off"
      />
      <Field label="Harga modal (Rp)" name="cost" {...NUMBER} defaultValue={product?.cost} required />
      <Field
        label="Harga jual (Rp)"
        name="price"
        {...NUMBER}
        min={1}
        defaultValue={product?.price}
        required
      />
      {product ? (
        <SelectField label="Status" name="status" defaultValue={product.active ? "active" : "inactive"}>
          <option value="active">Dijual</option>
          <option value="inactive">Nonaktif</option>
        </SelectField>
      ) : (
        <Field label="Stok awal" name="stock" {...NUMBER} defaultValue={0} />
      )}
      <Button disabled={busy}>Simpan</Button>
    </Form>
  );
}
