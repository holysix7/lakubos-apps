import { type TextInputProps, View } from "react-native";
import { Input } from "../atoms/input";
import { Text } from "../atoms/text";

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  return (
    <View className="gap-1.5">
      <Text bold>{label}</Text>
      <Input accessibilityLabel={label} invalid={Boolean(error)} {...props} />
      {error && (
        <Text size="sm" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      )}
    </View>
  );
}
