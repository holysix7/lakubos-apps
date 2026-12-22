import { Pressable, View } from "react-native";
import { Icon } from "../atoms/icon";
import { Text } from "../atoms/text";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
const SLOTS = [0, 1, 2, 3, 4, 5];
const KEY = "h-16 w-21 items-center justify-center rounded-2xl active:bg-laku";

export function PinPad({
  pin,
  onChange,
  disabled,
}: {
  pin: string;
  onChange: (pin: string) => void;
  disabled?: boolean;
}) {
  const digit = (d: string) => (
    <Pressable
      key={d}
      accessibilityRole="button"
      accessibilityLabel={d}
      disabled={disabled}
      onPress={() => onChange((pin + d).slice(0, SLOTS.length))}
      className={KEY}
    >
      <Text size="lg" bold>
        {d}
      </Text>
    </Pressable>
  );
  return (
    <View className="items-center gap-6">
      <View className="flex-row gap-3.5" accessible accessibilityLabel={`${pin.length} dari 6 angka terisi`}>
        {SLOTS.map((slot) => (
          <View
            key={slot}
            className={`size-4 rounded-full border-2 border-ink ${slot < pin.length ? "bg-ink" : "bg-paper"}`}
          />
        ))}
      </View>
      <View className="w-70 flex-row flex-wrap justify-center gap-3">
        {DIGITS.map(digit)}
        <View className="h-16 w-21" />
        {digit("0")}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hapus"
          disabled={disabled}
          onPress={() => onChange(pin.slice(0, -1))}
          className={KEY}
        >
          <Icon name="backspace" />
        </Pressable>
      </View>
    </View>
  );
}
