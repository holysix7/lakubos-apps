import type { ReactNode } from "react";
import { View } from "react-native";

export function Card({ children }: { children: ReactNode }) {
  return <View className="overflow-hidden rounded-2xl border border-line bg-surface">{children}</View>;
}
