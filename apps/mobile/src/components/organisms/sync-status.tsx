import type { outboxStatus } from "../../data/outbox";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { dateText, timeText } from "../../lib/dates";
import { useApp } from "../../providers/app-provider";
import { syncNow } from "../../services/sync";
import { Button } from "../atoms/button";
import { Card } from "../atoms/card";
import { Text } from "../atoms/text";
import { ListRow } from "../molecules/list-row";
import { ScreenTemplate } from "../templates/screen-template";

type Status = Awaited<ReturnType<typeof outboxStatus>>;

export function SyncStatus({ status, lastSync }: { status: Status; lastSync: string | null }) {
  const { ctx, refresh } = useApp();
  const sync = useAppMutation(async () => {
    await syncNow(ctx);
    await refresh();
  });
  return (
    <ScreenTemplate
      footer={
        <Button
          title={sync.busy ? "Lagi sync..." : "Sync sekarang"}
          icon="sync"
          onPress={sync.run}
          disabled={sync.busy}
        />
      }
    >
      <Card>
        <ListRow
          title="Terakhir sync"
          right={lastSync ? `${dateText(lastSync)} ${timeText(lastSync)}` : "Belum pernah"}
        />
        <ListRow title="Menunggu dikirim" right={String(status.pending)} />
        <ListRow
          title="Ditolak server"
          right={String(status.rejected)}
          tone={status.rejected > 0 ? "danger" : "ink"}
        />
      </Card>
      {status.errors.length > 0 && (
        <Card>
          {status.errors.map((error) => (
            <ListRow key={error.id} title={error.error} note={error.type} />
          ))}
        </Card>
      )}
      <Text size="sm" tone="muted">
        Sync jalan otomatis tiap menit saat ada internet.
      </Text>
    </ScreenTemplate>
  );
}
