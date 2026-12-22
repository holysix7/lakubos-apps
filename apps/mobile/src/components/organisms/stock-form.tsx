import { parseRupiah } from "@lakubos/core";
import { useState } from "react";
import { View } from "react-native";
import { countStock, type Product, receiveStock } from "../../data/products";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { useApp } from "../../providers/app-provider";
import { Button } from "../atoms/button";
import { Text } from "../atoms/text";
import { Choices } from "../molecules/choices";
import { Field } from "../molecules/field";

const MODES = [
  { value: "in", label: "Barang masuk" },
  { value: "count", label: "Hitung ulang" },
] as const;

export function StockForm({ product }: { product: Product }) {
  const { ctx, user } = useApp();
  const [mode, setMode] = useState<"in" | "count">("in");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const submit = useAppMutation(
    () => (mode === "in" ? receiveStock : countStock)(ctx, user!.id, product.id, parseRupiah(qty), note),
    {
      sync: true,
      onSuccess: () => {
        setQty("");
        setNote("");
      },
    },
  );
  return (
    <View className="gap-3.5 pt-2">
      <Text size="lg" bold>
        Stok sekarang: {product.stock}
      </Text>
      <Choices options={MODES} value={mode} onChange={setMode} />
      <Field
        label={mode === "in" ? "Jumlah yang masuk" : "Jumlah fisik di toko"}
        value={qty}
        onChangeText={setQty}
        keyboardType="number-pad"
      />
      <Field label="Catatan (boleh kosong)" value={note} onChangeText={setNote} maxLength={200} />
      <Button title="Ubah stok" kind="quiet" onPress={submit.run} disabled={submit.busy || qty === ""} />
    </View>
  );
}
