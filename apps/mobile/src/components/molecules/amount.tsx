import { formatRupiah } from "@lakubos/core";
import { View } from "react-native";
import { Text } from "../atoms/text";

export function Amount({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <View>
      <Text tone="muted">{label}</Text>
      <Text size="display" bold>
        {formatRupiah(value)}
      </Text>
      {note && <Text>{note}</Text>}
    </View>
  );
}
