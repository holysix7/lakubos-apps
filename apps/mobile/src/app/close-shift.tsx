import { formatRupiah } from "@lakubos/core";
import { router } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { Button } from "../components/atoms/button";
import { Text } from "../components/atoms/text";
import { Field } from "../components/molecules/field";
import { MoneyField } from "../components/molecules/money-field";
import { ScreenTemplate } from "../components/templates/screen-template";
import { closeShift } from "../data/shifts";
import { useAppMutation } from "../hooks/use-app-mutation";
import { useApp } from "../providers/app-provider";

export default function CloseShift() {
  const { ctx, user, clearCart } = useApp();
  const [counted, setCounted] = useState(0);
  const [note, setNote] = useState("");
  const close = useAppMutation(() => closeShift(ctx, user!.id, counted, note), {
    sync: true,
    onSuccess: ({ expected, difference }) => {
      clearCart();
      router.back();
      Alert.alert(
        "Shift ditutup",
        difference === 0
          ? `Pas, Bos! Kas ${formatRupiah(counted)}.`
          : `Kas seharusnya ${formatRupiah(expected)}, selisih ${formatRupiah(difference)}.`,
      );
    },
  });
  return (
    <ScreenTemplate footer={<Button title="Tutup shift" onPress={close.run} disabled={close.busy} />}>
      <Text tone="muted">Hitung semua uang tunai di laci, termasuk modal awal.</Text>
      <MoneyField label="Uang di laci" value={counted} onChange={setCounted} />
      <Field label="Catatan (wajib kalau ada selisih)" value={note} onChangeText={setNote} maxLength={300} />
    </ScreenTemplate>
  );
}
