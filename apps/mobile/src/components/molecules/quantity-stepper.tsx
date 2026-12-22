import { View } from "react-native";
import { IconButton } from "../atoms/icon-button";

export function QuantityStepper({
  name,
  qty,
  max,
  onChange,
}: {
  name: string;
  qty: number;
  max: number;
  onChange: (qty: number) => void;
}) {
  return (
    <View className="flex-row gap-2">
      <IconButton icon="minus" label={`Kurangi ${name}`} onPress={() => onChange(qty - 1)} />
      <IconButton
        icon="add"
        label={`Tambah ${name}`}
        disabled={qty >= max}
        onPress={() => onChange(qty + 1)}
      />
    </View>
  );
}
