import { pin } from "@lakubos/schema";
import { z } from "zod";
import { useAppForm } from "../../hooks/use-app-form";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { pinInputProps } from "../../lib/pin-input-props";
import { useApp } from "../../providers/app-provider";
import { changePin } from "../../services/auth";
import { Button } from "../atoms/button";
import { WelcomeTemplate } from "../templates/screen-template";

const schema = z
  .object({ pin, pinAgain: z.string() })
  .refine((v) => v.pin === v.pinAgain, { path: ["pinAgain"], message: "PIN dan ulangannya tidak sama" });

export function NewPinForm() {
  const { ctx, temporaryPin, finishSignIn, signOut } = useApp();
  const save = useAppMutation(async (newPin: string) => {
    const { user, pin: currentPin } = temporaryPin!;
    await changePin(ctx, user.id, currentPin, newPin);
    finishSignIn({ user, mustChangePin: false }, newPin);
  });
  const form = useAppForm({
    defaultValues: { pin: "", pinAgain: "" },
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => save.run(value.pin),
  });
  return (
    <WelcomeTemplate
      title={`Halo, ${temporaryPin?.user.name ?? ""}`}
      subtitle="PIN dari owner cuma sementara. Buat PIN kamu sendiri dulu."
      footer={
        <>
          <Button title="Simpan PIN" onPress={() => void form.handleSubmit()} disabled={save.busy} />
          <Button title="Keluar" kind="quiet" onPress={signOut} />
        </>
      }
    >
      <form.AppField name="pin">
        {(field) => <field.TextField label="PIN baru" {...pinInputProps} />}
      </form.AppField>
      <form.AppField name="pinAgain">
        {(field) => <field.TextField label="Ulangi PIN baru" {...pinInputProps} />}
      </form.AppField>
    </WelcomeTemplate>
  );
}
