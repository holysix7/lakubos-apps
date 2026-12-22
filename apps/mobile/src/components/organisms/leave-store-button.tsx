import { outboxStatus } from "../../data/outbox";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { useLocalQuery } from "../../hooks/use-local-query";
import { confirm } from "../../lib/dialog";
import { queryClient } from "../../lib/query-client";
import { useApp } from "../../providers/app-provider";
import { forgetStore, leaveStore } from "../../services/auth";
import { Button } from "../atoms/button";

/** Kosongkan HP supaya bisa dipakai di warung lain. */
export function LeaveStoreButton() {
  const { ctx, connected, storeName, signOut, refresh } = useApp();
  const { data: outbox } = useLocalQuery(["sync", "outbox"], outboxStatus);
  const leave = useAppMutation(async () => {
    await (connected ? leaveStore(ctx) : forgetStore(ctx));
    // Data warung lama jangan sempat tampil di warung berikutnya.
    queryClient.removeQueries();
    signOut();
    await refresh();
  });
  if (!storeName || !outbox) return null;

  // Yang ditolak server juga cuma ada di HP ini. Selama terhubung, sisanya dikirim dulu sebelum dihapus.
  const lost = outbox.rejected + (connected ? 0 : outbox.pending);
  const message = [
    "Data warung dihapus dari HP ini. Yang sudah terkirim tetap ada di web, kecuali rincian kas masuk/keluar.",
    lost > 0 && `${lost} data yang tidak tersimpan di server akan HILANG.`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return (
    <Button
      title={connected ? "Keluar dari warung" : "Pakai warung lain"}
      kind={connected ? "danger" : "quiet"}
      disabled={leave.busy}
      onPress={() => confirm(`Keluar dari ${storeName}?`, message, "Keluar", leave.run)}
    />
  );
}
