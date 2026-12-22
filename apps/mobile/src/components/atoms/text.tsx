import { Text as NativeText, type TextProps } from "react-native";

const SIZE = {
  sm: "text-sm",
  base: "text-base",
  lg: "text-xl",
  xl: "text-3xl",
  display: "text-4xl",
} as const;
const TONE = { ink: "text-ink", muted: "text-muted", danger: "text-danger" } as const;

export interface AppTextProps extends TextProps {
  size?: keyof typeof SIZE;
  tone?: keyof typeof TONE;
  bold?: boolean;
}

export function Text({ size = "base", tone = "ink", bold = false, className = "", ...props }: AppTextProps) {
  return (
    <NativeText
      {...props}
      className={`font-sans ${SIZE[size]} ${TONE[tone]} ${bold ? "font-bold" : "font-normal"} ${className}`}
    />
  );
}
