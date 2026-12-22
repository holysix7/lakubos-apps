import { Pressable } from "react-native";
import { Icon, type IconName } from "./icon";

export function IconButton({
  icon,
  label,
  onPress,
  disabled = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`size-12 items-center justify-center rounded-xl border border-line bg-surface ${disabled ? "opacity-45" : "active:opacity-75"}`}
    >
      <Icon name={icon} />
    </Pressable>
  );
}
