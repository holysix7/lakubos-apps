import { Pressable, View } from "react-native";
import { Text } from "../atoms/text";

export function Choices<T extends string>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View className="flex-row flex-wrap gap-2" accessibilityRole="radiogroup">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option.value)}
            className={`min-h-12 justify-center rounded-xl border px-4 ${selected ? "border-laku bg-laku" : "border-line bg-surface"}`}
          >
            <Text bold={selected}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
