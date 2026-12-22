import type { ReactNode } from "react";
import { View } from "react-native";

/** Daftar panjang: alat pencarian di atas, daftar mengisi sisa layar, tombol opsional di bawah. */
export function ListTemplate({
  tools,
  children,
  footer,
}: {
  tools: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <View className="flex-1 bg-paper">
      <View className="gap-3 p-4">{tools}</View>
      <View className="flex-1">{children}</View>
      {footer}
    </View>
  );
}
