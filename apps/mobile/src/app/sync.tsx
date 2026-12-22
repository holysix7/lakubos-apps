import { SyncStatus } from "../components/organisms/sync-status";
import { outboxStatus } from "../data/outbox";
import { getSetting } from "../data/settings";
import { useLocalQuery } from "../hooks/use-local-query";

export default function Sync() {
  const { data } = useLocalQuery(["sync"], async (ctx) => ({
    lastSync: await getSetting(ctx, "lastSyncAt"),
    status: await outboxStatus(ctx),
  }));
  return data ? <SyncStatus status={data.status} lastSync={data.lastSync} /> : null;
}
