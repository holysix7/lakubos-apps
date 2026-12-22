import { useState } from "react";
import { openShift } from "../../data/shifts";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { useApp } from "../../providers/app-provider";
import { Button } from "../atoms/button";
import { Text } from "../atoms/text";
import { MoneyField } from "../molecules/money-field";
import { ScreenTemplate } from "../templates/screen-template";

export function OpenShiftForm() {
  const { ctx, user } = useApp();
  const [cash, setCash] = useState(0);
  const open = useAppMutation(() => openShift(ctx, user!.id, cash), { sync: true });
  return (
    <ScreenTemplate footer={<Button title="Buka shift" onPress={open.run} disabled={open.busy} />}>
      <Text size="xl" bold>
        Halo, {user?.name}
      </Text>
      <Text tone="muted">Hitung uang di laci dulu, lalu buka shift.</Text>
      <MoneyField label="Modal kas awal" value={cash} onChange={setCash} />
    </ScreenTemplate>
  );
}
