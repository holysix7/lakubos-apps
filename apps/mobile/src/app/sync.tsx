import { EmptyState } from "../components/molecules/empty-state";
import { PairDeviceForm } from "../components/organisms/pair-device-form";
import { SyncStatus } from "../components/organisms/sync-status";
import { ScreenTemplate } from "../components/templates/screen-template";
import { outboxStatus } from "../data/outbox";
import { getSetting } from "../data/settings";
import { useLocalQuery } from "../hooks/use-local-query";
import { isPaired, syncConfigured } from "../services/sync";

export default function Sync() {
  const { data } = useLocalQuery(["sync"], async (ctx) => ({
    paired: await isPaired(),
    lastSync: await getSetting(ctx, "lastSyncAt"),
    status: await outboxStatus(ctx),
  }));
  if (!syncConfigured) {
    return (
      <ScreenTemplate>
        <EmptyState>Server belum diatur. Isi EXPO_PUBLIC_API_URL, lalu build ulang.</EmptyState>
      </ScreenTemplate>
    );
  }
  if (!data) return null;
  return data.paired ? <SyncStatus status={data.status} lastSync={data.lastSync} /> : <PairDeviceForm />;
}
