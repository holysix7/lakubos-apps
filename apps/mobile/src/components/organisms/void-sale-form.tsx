import { can } from "@lakubos/core";
import { useState } from "react";
import { View } from "react-native";
import { UserError } from "../../data/context";
import { voidSale } from "../../data/sales";
import { listUsers } from "../../data/users";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { useLocalQuery } from "../../hooks/use-local-query";
import { pinInputProps } from "../../lib/pin-input-props";
import { useApp } from "../../providers/app-provider";
import { signIn } from "../../services/auth";
import { Button } from "../atoms/button";
import { Text } from "../atoms/text";
import { Choices } from "../molecules/choices";
import { Field } from "../molecules/field";

export function VoidSaleForm({ saleId, onDone }: { saleId: string; onDone: () => void }) {
  const { ctx } = useApp();
  const { data: users = [] } = useLocalQuery(["users"], listUsers);
  const approvers = users.filter((user) => can(user.role, "sale:void"));
  const [chosen, setChosen] = useState("");
  const [reason, setReason] = useState("");
  const [pin, setPin] = useState("");
  const approverId = chosen || (approvers[0]?.id ?? "");

  const submit = useAppMutation(
    async () => {
      if (!reason.trim()) throw new UserError("Alasan pembatalan wajib diisi");
      const { mustChangePin } = await signIn(ctx, approverId, pin);
      if (mustChangePin)
        throw new UserError("PIN ini masih sementara. Masuk dulu di HP ini untuk menggantinya.");
      await voidSale(ctx, saleId, approverId, reason);
    },
    { sync: true, onSuccess: onDone },
  );

  return (
    <View className="gap-3.5">
      <Field label="Alasan dibatalkan" value={reason} onChangeText={setReason} maxLength={200} />
      <Text bold>Disetujui oleh</Text>
      <Choices
        options={approvers.map((user) => ({ value: user.id, label: user.name }))}
        value={approverId}
        onChange={setChosen}
      />
      <Field label="PIN yang menyetujui" value={pin} onChangeText={setPin} {...pinInputProps} />
      <Button title="Batalkan transaksi" kind="danger" onPress={submit.run} disabled={submit.busy} />
    </View>
  );
}
