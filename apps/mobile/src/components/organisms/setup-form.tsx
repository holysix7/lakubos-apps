import { z } from "zod";
import { setupStore } from "../../data/users";
import { useAppForm } from "../../hooks/use-app-form";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { pinInputProps } from "../../lib/pin-input-props";
import { useApp } from "../../providers/app-provider";
import { Button } from "../atoms/button";
import { Text } from "../atoms/text";
import { WelcomeTemplate } from "../templates/screen-template";

const schema = z
  .object({
    storeName: z.string().trim().min(1, "Nama toko wajib diisi"),
    ownerName: z.string().trim().min(1, "Nama owner wajib diisi"),
    pin: z.string().regex(/^\d{6}$/, "PIN harus 6 angka"),
    pinAgain: z.string(),
  })
  .refine((v) => v.pin === v.pinAgain, { path: ["pinAgain"], message: "PIN dan ulangannya tidak sama" });

export function SetupForm() {
  const { ctx, refresh, setUser } = useApp();
  const create = useAppMutation(async (values: z.infer<typeof schema>) => {
    setUser(await setupStore(ctx, values));
    await refresh();
  });
  const form = useAppForm({
    defaultValues: { storeName: "", ownerName: "", pin: "", pinAgain: "" },
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => create.run(value),
  });
  return (
    <WelcomeTemplate
      title="Laku, Bos!"
      subtitle="Isi data toko dulu, baru bisa jualan."
      footer={<Button title="Buat toko" onPress={() => void form.handleSubmit()} disabled={create.busy} />}
    >
      <form.AppField name="storeName">
        {(field) => <field.TextField label="Nama toko" maxLength={80} />}
      </form.AppField>
      <form.AppField name="ownerName">
        {(field) => <field.TextField label="Nama kamu (owner)" maxLength={80} />}
      </form.AppField>
      <form.AppField name="pin">
        {(field) => <field.TextField label="PIN 6 angka" {...pinInputProps} />}
      </form.AppField>
      <form.AppField name="pinAgain">
        {(field) => <field.TextField label="Ulangi PIN" {...pinInputProps} />}
      </form.AppField>
      <Text size="sm" tone="muted">
        Catat PIN ini. Kalau lupa, belum ada cara buat reset.
      </Text>
    </WelcomeTemplate>
  );
}
