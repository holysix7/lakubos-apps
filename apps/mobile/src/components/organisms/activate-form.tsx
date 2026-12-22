import { pin, storeCode, username } from "@lakubos/schema";
import { useState } from "react";
import { Linking } from "react-native";
import { z } from "zod";
import { outboxStatus } from "../../data/outbox";
import { useAppForm } from "../../hooks/use-app-form";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { useLocalQuery } from "../../hooks/use-local-query";
import { pinInputProps } from "../../lib/pin-input-props";
import { useApp } from "../../providers/app-provider";
import { webUrl } from "../../services/api";
import { activateDevice } from "../../services/auth";
import { Button } from "../atoms/button";
import { Card } from "../atoms/card";
import { Text } from "../atoms/text";
import { WelcomeTemplate } from "../templates/screen-template";
import { LeaveStoreButton } from "./leave-store-button";

const schema = z.object({ storeCode, username, pin });

export function ActivateForm() {
  const app = useApp();
  const { ctx } = app;
  // Terisi kalau warungnya masih dipakai di HP lain.
  const [conflict, setConflict] = useState<string | null>(null);
  const { data: outbox } = useLocalQuery(["sync", "outbox"], outboxStatus);

  const login = useAppMutation(
    async (input: { storeCode: string; username: string; pin: string; replaceDevice: boolean }) => {
      const result = await activateDevice(ctx, input);
      if (typeof result === "string") return setConflict(result);
      app.finishSignIn(result, input.pin);
      await app.refresh();
    },
    { sync: true },
  );
  const form = useAppForm({
    defaultValues: { storeCode: app.storeCode ?? "", username: "", pin: "" },
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => login.run({ ...schema.parse(value), replaceDevice: conflict !== null }),
  });

  return (
    <WelcomeTemplate
      title="Laku, Bos!"
      subtitle={
        app.storeName
          ? `HP ini sudah dikeluarkan dari ${app.storeName}. Masuk lagi untuk melanjutkan.`
          : "Masuk ke warung kamu. Cukup sekali di HP ini, dan butuh internet."
      }
      footer={
        <>
          <Button
            title={conflict ? "Keluarkan HP lama dan masuk di sini" : "Masuk"}
            kind={conflict ? "danger" : "primary"}
            onPress={() => void form.handleSubmit()}
            disabled={login.busy}
          />
          {conflict ? (
            <Button title="Tidak jadi" kind="quiet" onPress={() => setConflict(null)} />
          ) : (
            webUrl && (
              <Button
                title="Belum punya warung? Daftar"
                kind="quiet"
                onPress={() => void Linking.openURL(`${webUrl}/register`)}
              />
            )
          )}
          {!conflict && <LeaveStoreButton />}
        </>
      }
    >
      {conflict && (
        <Card>
          <Text bold tone="danger">
            {conflict}
          </Text>
          <Text>
            Kalau dilanjutkan, HP itu langsung keluar. Transaksinya yang belum terkirim tidak ikut pindah ke
            HP ini. Kalau HP lamanya masih ada, buka dulu app-nya sampai selesai sync.
          </Text>
        </Card>
      )}
      <form.AppField name="storeCode">
        {(field) => (
          <field.TextField
            label="Kode warung"
            placeholder="Contoh: BERKAH2718"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={14}
          />
        )}
      </form.AppField>
      <form.AppField name="username">
        {(field) => (
          <field.TextField label="Username" autoCapitalize="none" autoCorrect={false} maxLength={20} />
        )}
      </form.AppField>
      <form.AppField name="pin">
        {(field) => <field.TextField label="PIN 6 angka" {...pinInputProps} />}
      </form.AppField>
      <Text size="sm" tone="muted">
        Kode warung dan akunnya ada di dashboard web. Kalau kamu kasir, minta ke owner.
      </Text>
      {outbox !== undefined && outbox.pending > 0 && (
        <Text size="sm" tone="muted">
          Ada {outbox.pending} data di HP ini yang belum terkirim. Datanya aman dan dikirim setelah kamu
          masuk.
        </Text>
      )}
    </WelcomeTemplate>
  );
}
