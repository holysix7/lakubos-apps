import { formatRupiah } from "@lakubos/core";
import { Pressable, View } from "react-native";
import { Icon } from "../atoms/icon";
import { Text } from "../atoms/text";

export function CartBar({ count, total, onPress }: { count: number; total: number; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="m-3 flex-row items-center justify-between rounded-2xl bg-laku p-4 active:opacity-80"
    >
      <View className="flex-row items-center gap-2">
        <Icon name="cart" size={22} />
        <Text>{count} barang</Text>
      </View>
      <Text size="lg" bold>
        Bayar {formatRupiah(total)}
      </Text>
    </Pressable>
  );
}
