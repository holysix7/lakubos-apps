import { can, ROLE_LABEL } from "@lakubos/core";
import { router } from "expo-router";
import { Linking } from "react-native";
import { Button } from "../../components/atoms/button";
import { Card } from "../../components/atoms/card";
import { Text } from "../../components/atoms/text";
import { Toggle } from "../../components/atoms/toggle";
import { ListRow } from "../../components/molecules/list-row";
import { LeaveStoreButton } from "../../components/organisms/leave-store-button";
import { ScreenTemplate } from "../../components/templates/screen-template";
import { getSetting, setSetting } from "../../data/settings";
import { currentShift } from "../../data/shifts";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { useLocalQuery } from "../../hooks/use-local-query";
import { timeText } from "../../lib/dates";
import { useApp } from "../../providers/app-provider";
import { webUrl } from "../../services/api";

export default function More() {
  const { ctx, user, plan, storeName, storeCode, signOut } = useApp();
  const { data: shift } = useLocalQuery(["shift"], (c) => currentShift(c));
  const { data: voice } = useLocalQuery(["voice"], async (c) => (await getSetting(c, "voice")) !== "off");
  const setVoice = useAppMutation((on: boolean) => setSetting(ctx, "voice", on ? "on" : "off"));
  if (!user) return null;

  return (
    <ScreenTemplate>
      <Text tone="muted">
        {user.name}, {ROLE_LABEL[user.role]}
      </Text>
      <Text tone="muted">
        {storeName}, kode {storeCode}
      </Text>
      {shift && (
        <Card>
          <ListRow title={`Shift ${shift.cashier}`} note={`Buka jam ${timeText(shift.opened_at)}`} />
          <ListRow icon="wallet" title="Kas masuk/keluar" onPress={() => router.push("/cash")} />
          <ListRow icon="check" title="Tutup shift" onPress={() => router.push("/close-shift")} />
        </Card>
      )}
      {can(user.role, "user:manage") && (
        <Card>
          <ListRow
            icon="users"
            title="Pengguna"
            note="Tambah kasir dan reset PIN lewat web"
            onPress={() => void Linking.openURL(`${webUrl}/staff`)}
          />
          <ListRow
            icon="sync"
            title="Status sync"
            note="Data dikirim otomatis ke dashboard web"
            onPress={() => router.push("/sync")}
          />
          <ListRow
            icon="crown"
            title="Lakubos Pro"
            note={plan === "PRO" ? "Aktif" : "Kamu pakai paket Free"}
            onPress={() => router.push("/pro")}
          />
        </Card>
      )}
      <Card>
        <ListRow
          icon="voice"
          title={'Suara "Laku, Bos!"'}
          note="Bunyi tiap transaksi lunas"
          right={<Toggle label="Suara Laku, Bos!" value={voice ?? true} onChange={setVoice.run} />}
        />
      </Card>
      <Button title="Ganti pengguna" kind="quiet" icon="users" onPress={signOut} />
      <LeaveStoreButton />
    </ScreenTemplate>
  );
}
