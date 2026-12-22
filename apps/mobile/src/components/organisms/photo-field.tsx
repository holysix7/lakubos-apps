import { View } from "react-native";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { type Photo, pickPhoto } from "../../services/photo";
import { Button } from "../atoms/button";
import { Text } from "../atoms/text";
import { ProductImage } from "../molecules/product-image";

/** undefined = foto tidak diubah, null = dihapus. */
export type PhotoChange = Photo | null | undefined;

export function PhotoField({
  imageId,
  value,
  onChange,
}: {
  imageId: string | null;
  value: PhotoChange;
  onChange: (value: PhotoChange) => void;
}) {
  const pick = useAppMutation(async (from: "camera" | "gallery") => {
    const photo = await pickPhoto(from);
    if (photo) onChange(photo);
  });
  const current = value === undefined ? imageId : null;
  return (
    <View className="gap-2.5">
      <View className="flex-row items-center gap-4">
        <ProductImage imageId={current} localUri={value?.uri} size={96} />
        <View className="flex-1 gap-2">
          <Button title="Ambil foto" kind="quiet" onPress={() => pick.run("camera")} disabled={pick.busy} />
          <Button
            title="Pilih dari galeri"
            kind="quiet"
            onPress={() => pick.run("gallery")}
            disabled={pick.busy}
          />
        </View>
      </View>
      {(current || value) && (
        <Button title="Hapus foto" kind="danger" onPress={() => onChange(imageId ? null : undefined)} />
      )}
      <Text size="sm" tone="muted">
        Foto boleh kosong. Mengirim foto butuh internet.
      </Text>
    </View>
  );
}
