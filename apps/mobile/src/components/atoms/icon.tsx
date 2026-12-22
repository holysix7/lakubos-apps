import icons from "@lakubos/design/icon-names.json";
import { Iconify } from "react-native-iconify";
import { useCSSVariable } from "uniwind";

export type IconName = keyof typeof icons;

/** Ikon baru didaftarkan di packages/design/icon-names.json. */
export function Icon({ name, size = 24, color }: { name: IconName; size?: number; color?: string }) {
  const ink = useCSSVariable("--color-ink");
  return <Iconify icon={icons[name]} size={size} color={color ?? String(ink)} />;
}
