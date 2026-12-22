import { useApp } from "../providers/app-provider";
import { syncNow } from "../services/sync";
import { useAppMutation } from "./use-app-mutation";

/** Sync atas permintaan pengguna. Beda dengan sync otomatis, kegagalannya ditampilkan. */
export function useSyncNow() {
  const { ctx, refresh } = useApp();
  return useAppMutation(async () => {
    try {
      await syncNow(ctx);
    } finally {
      // Kalau ternyata HP sudah dikeluarkan, layar login harus langsung muncul.
      await refresh();
    }
  });
}
