import { parseRupiah } from "@lakubos/core";
import { router } from "expo-router";
import { useState } from "react";
import { z } from "zod";
import { UserError } from "../../data/context";
import { type Product, saveProduct } from "../../data/products";
import { useAppForm } from "../../hooks/use-app-form";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { confirm, notify } from "../../lib/dialog";
import { useApp } from "../../providers/app-provider";
import { uploadPhoto } from "../../services/photo";
import { Button } from "../atoms/button";
import { Choices } from "../molecules/choices";
import { ScreenTemplate } from "../templates/screen-template";
import { BarcodeScanner } from "./barcode-scanner";
import { type PhotoChange, PhotoField } from "./photo-field";
import { StockForm } from "./stock-form";

const schema = z.object({
  name: z.string().trim().min(1, "Nama produk wajib diisi"),
  sku: z.string(),
  cost: z.number(),
  price: z.number().positive("Harga jual wajib diisi"),
  status: z.enum(["active", "inactive"]),
  stock: z.string(),
});
type Values = z.infer<typeof schema>;

const STATUS = [
  { value: "active", label: "Dijual" },
  { value: "inactive", label: "Nonaktif" },
] as const;

export function ProductForm({ product }: { product: Product | null }) {
  const { ctx, user } = useApp();
  const [scanning, setScanning] = useState(false);
  const [photo, setPhoto] = useState<PhotoChange>();
  const save = useAppMutation(
    async (values: Values) => {
      const id = await saveProduct(ctx, user!.id, {
        id: product?.id,
        name: values.name,
        sku: values.sku,
        price: values.price,
        cost: values.cost,
        active: values.status === "active",
        initialStock: parseRupiah(values.stock),
      });
      if (photo === undefined) return;
      // Produknya sudah tersimpan, jadi foto yang gagal tidak boleh membuat pengguna menyimpan dua kali.
      await uploadPhoto(ctx, user!.id, id, photo).catch((error: unknown) => {
        const reason = error instanceof UserError ? error.message : "Ada yang salah.";
        notify("Produk tersimpan, fotonya belum", `${reason} Buka produknya lagi untuk mengulang fotonya.`);
      });
    },
    { sync: true, onSuccess: () => router.back() },
  );

  const form = useAppForm({
    defaultValues: {
      name: product?.name ?? "",
      sku: product?.sku ?? "",
      cost: product?.cost ?? 0,
      price: product?.price ?? 0,
      status: product?.active === 0 ? "inactive" : "active",
      stock: "",
    } as Values,
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => {
      if (value.cost <= value.price) return save.run(value);
      confirm("Harga jual di bawah modal", "Tetap simpan?", "Simpan", () => save.run(value));
    },
  });

  return (
    <ScreenTemplate
      footer={<Button title="Simpan" onPress={() => void form.handleSubmit()} disabled={save.busy} />}
    >
      <PhotoField imageId={product?.image_id ?? null} value={photo} onChange={setPhoto} />
      <form.AppField name="name">
        {(field) => <field.TextField label="Nama produk" maxLength={120} />}
      </form.AppField>
      <form.AppField name="sku">
        {(field) => (
          <field.TextField label="SKU atau barcode (boleh kosong)" autoCapitalize="none" maxLength={64} />
        )}
      </form.AppField>
      <Button title="Scan barcode" kind="quiet" icon="scan" onPress={() => setScanning(true)} />
      <form.AppField name="cost">{(field) => <field.MoneyField label="Harga modal" />}</form.AppField>
      <form.AppField name="price">{(field) => <field.MoneyField label="Harga jual" />}</form.AppField>
      {product ? (
        <>
          <form.AppField name="status">
            {(field) => <Choices options={STATUS} value={field.state.value} onChange={field.handleChange} />}
          </form.AppField>
          <StockForm product={product} />
        </>
      ) : (
        <form.AppField name="stock">
          {(field) => <field.TextField label="Stok awal" keyboardType="number-pad" placeholder="0" />}
        </form.AppField>
      )}
      <BarcodeScanner
        visible={scanning}
        onClose={() => setScanning(false)}
        onScan={(code) => {
          form.setFieldValue("sku", code);
          setScanning(false);
        }}
      />
    </ScreenTemplate>
  );
}
