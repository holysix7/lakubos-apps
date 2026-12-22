import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { webUrl } from "../../services/api";
import { deviceToken } from "../../services/device-token";
import { Icon } from "../atoms/icon";

/**
 * Gambar default selalu ada di belakang foto. Jadi tetap tampil kalau produk belum punya foto,
 * atau fotonya belum sempat diunduh dan HP sedang offline.
 */
export function ProductImage({
  imageId,
  localUri,
  size,
}: {
  imageId: string | null;
  /** Foto yang baru dipilih dan belum dikirim. */
  localUri?: string;
  /** Kosong = selebar tempatnya. */
  size?: number;
}) {
  const { data: token } = useQuery({ queryKey: ["device-token"], queryFn: () => deviceToken.get() });
  const remote = imageId &&
    token && {
      uri: `${webUrl}/api/images/${imageId}`,
      headers: { Authorization: `Bearer ${token}` },
      cacheKey: imageId,
    };
  const source = localUri ? { uri: localUri } : remote;
  return (
    <View
      className="items-center justify-center overflow-hidden rounded-xl bg-paper"
      style={size ? { width: size, height: size } : { width: "100%", height: 96 }}
    >
      <Icon name="product" size={size ? size / 2 : 40} />
      {source && (
        <Image
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          // Disimpan di penyimpanan HP, tidak menumpuk di RAM.
          cachePolicy="disk"
          recyclingKey={localUri ?? imageId}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      )}
    </View>
  );
}
