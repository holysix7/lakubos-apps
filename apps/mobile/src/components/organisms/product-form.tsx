import { parseRupiah } from "@lakubos/core";
import { router } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { z } from "zod";
import { type Product, saveProduct } from "../../data/products";
import { useAppForm } from "../../hooks/use-app-form";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { useApp } from "../../providers/app-provider";
import { Button } from "../atoms/button";
import { Choices } from "../molecules/choices";
import { ScreenTemplate } from "../templates/screen-template";
import { BarcodeScanner } from "./barcode-scanner";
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
  const save = useAppMutation(
    (values: Values) =>
      saveProduct(ctx, user!.id, {
        id: product?.id,
        name: values.name,
        sku: values.sku,
        price: values.price,
        cost: values.cost,
        active: values.status === "active",
        initialStock: parseRupiah(values.stock),
      }),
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
      Alert.alert("Harga jual di bawah modal", "Tetap simpan?", [
        { text: "Cek lagi", style: "cancel" },
        { text: "Simpan", onPress: () => save.run(value) },
      ]);
    },
  });

  return (
    <ScreenTemplate
      footer={<Button title="Simpan" onPress={() => void form.handleSubmit()} disabled={save.busy} />}
    >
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
