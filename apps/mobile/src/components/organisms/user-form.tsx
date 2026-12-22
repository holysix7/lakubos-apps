import { View } from "react-native";
import { z } from "zod";
import { addUser } from "../../data/users";
import { useAppForm } from "../../hooks/use-app-form";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { pinInputProps } from "../../lib/pin-input-props";
import { useApp } from "../../providers/app-provider";
import { Button } from "../atoms/button";
import { Text } from "../atoms/text";
import { Choices } from "../molecules/choices";

const schema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi"),
  role: z.enum(["CASHIER", "ADMIN"]),
  pin: z.string().regex(/^\d{6}$/, "PIN harus 6 angka"),
});
type Values = z.infer<typeof schema>;

const ROLES = [
  { value: "CASHIER", label: "Kasir" },
  { value: "ADMIN", label: "Admin" },
] as const;

export function UserForm() {
  const { ctx, user } = useApp();
  const form = useAppForm({
    defaultValues: { name: "", role: "CASHIER", pin: "" } as Values,
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => add.run(value),
  });
  const add = useAppMutation((values: Values) => addUser(ctx, user!, values), {
    onSuccess: () => form.reset(),
  });
  return (
    <View className="gap-4">
      <Text size="lg" bold>
        Tambah pengguna
      </Text>
      <form.AppField name="name">{(field) => <field.TextField label="Nama" maxLength={80} />}</form.AppField>
      <form.AppField name="role">
        {(field) => <Choices options={ROLES} value={field.state.value} onChange={field.handleChange} />}
      </form.AppField>
      <form.AppField name="pin">
        {(field) => <field.TextField label="PIN 6 angka" {...pinInputProps} />}
      </form.AppField>
      <Button title="Tambah" icon="add" onPress={() => void form.handleSubmit()} disabled={add.busy} />
    </View>
  );
}
