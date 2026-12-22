import { type IconifyIcon, Icon as IconifyIconView } from "@iconify/react";
import icons from "@lakubos/design/icons.generated.json";

export type IconName = keyof typeof icons;

/** Data ikon ikut di-bundle, jadi langsung tampil dari server tanpa memanggil API Iconify. */
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <IconifyIconView icon={icons[name] as IconifyIcon} width={size} height={size} ssr aria-hidden />;
}
