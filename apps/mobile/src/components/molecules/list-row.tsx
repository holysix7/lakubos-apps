import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "../atoms/icon";
import { type AppTextProps, Text } from "../atoms/text";

export function ListRow({
  title,
  note,
  right,
  icon,
  image,
  tone = "ink",
  onPress,
}: {
  title: string;
  note?: string;
  right?: ReactNode;
  icon?: IconName;
  image?: ReactNode;
  tone?: AppTextProps["tone"];
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      disabled={!onPress}
      onPress={onPress}
      className="min-h-14 flex-row items-center gap-3 px-4 py-2.5 active:bg-paper"
    >
      {icon && <Icon name={icon} size={22} />}
      {image}
      <View className="flex-1">
        <Text tone={tone}>{title}</Text>
        {note && (
          <Text size="sm" tone="muted">
            {note}
          </Text>
        )}
      </View>
      {typeof right === "string" ? <Text className="tabular-nums">{right}</Text> : right}
      {right === undefined && onPress && <Icon name="chevron-right" size={20} />}
    </Pressable>
  );
}
