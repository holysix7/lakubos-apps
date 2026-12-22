import { useState } from "react";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { useApp } from "../../providers/app-provider";
import { pair } from "../../services/sync";
import { Button } from "../atoms/button";
import { Text } from "../atoms/text";
import { Field } from "../molecules/field";
import { ScreenTemplate } from "../templates/screen-template";

export function PairDeviceForm() {
  const { ctx } = useApp();
  const [code, setCode] = useState("");
  const [deviceName, setDeviceName] = useState("HP kasir");
  const connect = useAppMutation(() => pair(ctx, code, deviceName), { sync: true });
  return (
    <ScreenTemplate footer={<Button title="Hubungkan" onPress={connect.run} disabled={connect.busy} />}>
      <Text tone="muted">Buka dashboard Lakubos di browser, pilih HP kasir, lalu buat kode.</Text>
      <Field
        label="Kode dari web"
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={8}
      />
      <Field label="Nama HP ini" value={deviceName} onChangeText={setDeviceName} maxLength={80} />
    </ScreenTemplate>
  );
}
