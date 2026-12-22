import { router } from "expo-router";
import { useState } from "react";
import { Button } from "../components/atoms/button";
import { Choices } from "../components/molecules/choices";
import { Field } from "../components/molecules/field";
import { MoneyField } from "../components/molecules/money-field";
import { ScreenTemplate } from "../components/templates/screen-template";
import { moveCash } from "../data/shifts";
import { useAppMutation } from "../hooks/use-app-mutation";
import { useApp } from "../providers/app-provider";

const TYPES = [
  { value: "OUT", label: "Kas keluar" },
  { value: "IN", label: "Kas masuk" },
] as const;

export default function Cash() {
  const { ctx, user } = useApp();
  const [type, setType] = useState<"IN" | "OUT">("OUT");
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState("");
  const save = useAppMutation(() => moveCash(ctx, user!.id, type, amount, note), {
    onSuccess: () => router.back(),
  });
  return (
    <ScreenTemplate footer={<Button title="Simpan" onPress={save.run} disabled={save.busy} />}>
      <Choices options={TYPES} value={type} onChange={setType} />
      <MoneyField label="Nominal" value={amount} onChange={setAmount} />
      <Field
        label="Buat apa?"
        value={note}
        onChangeText={setNote}
        placeholder="Contoh: beli plastik"
        maxLength={200}
      />
    </ScreenTemplate>
  );
}
