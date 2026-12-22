import { useCSSVariable } from "uniwind";

/** Navigator tidak menerima className, jadi token Tailwind dibaca di sini. */
export function useHeaderStyle() {
  const [paper, ink, muted, font] = useCSSVariable([
    "--color-paper",
    "--color-ink",
    "--color-muted",
    "--font-sans",
  ]).map(String) as [string, string, string, string];
  return {
    header: {
      headerStyle: { backgroundColor: paper },
      headerShadowVisible: false,
      headerTintColor: ink,
      headerTitleStyle: { fontFamily: font, fontWeight: "700" },
    },
    background: paper,
    ink,
    muted,
    font,
  } as const;
}
