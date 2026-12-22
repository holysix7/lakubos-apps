import { Pressable } from "react-native";
import { Icon, type IconName } from "./icon";
import { Text } from "./text";

const KIND = {
  primary: "bg-laku",
  quiet: "border border-line bg-surface",
  danger: "border border-line bg-surface",
} as const;

export interface ButtonProps {
  title: string;
  onPress: () => void;
  kind?: keyof typeof KIND;
  disabled?: boolean;
  icon?: IconName;
}

export function Button({ title, onPress, kind = "primary", disabled = false, icon }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-13 flex-row items-center justify-center gap-2 rounded-xl px-4 ${KIND[kind]} ${disabled ? "opacity-45" : "active:opacity-75"}`}
    >
      {icon && <Icon name={icon} size={20} />}
      <Text bold tone={kind === "danger" ? "danger" : "ink"} className="text-center">
        {title}
      </Text>
    </Pressable>
  );
}
