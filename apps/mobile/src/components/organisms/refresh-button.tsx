import { ActivityIndicator, Pressable } from "react-native";
import { useSyncNow } from "../../hooks/use-sync-now";
import { Icon } from "../atoms/icon";

/** Kirim data yang antre, lalu ambil produk, stok, dan pengguna terbaru dari server. */
export function RefreshButton() {
  const sync = useSyncNow();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Muat ulang"
      accessibilityState={{ busy: sync.busy, disabled: sync.busy }}
      disabled={sync.busy}
      onPress={() => sync.run()}
      className="mr-2 size-12 items-center justify-center rounded-xl active:opacity-60"
    >
      {sync.busy ? <ActivityIndicator /> : <Icon name="sync" />}
    </Pressable>
  );
}
