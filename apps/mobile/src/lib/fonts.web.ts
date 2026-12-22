import regular from "@expo-google-fonts/plus-jakarta-sans/400Regular/PlusJakartaSans_400Regular.ttf";
import bold from "@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf";
import { Asset } from "expo-asset";

// Versi browser cuma dipakai tes Playwright. Nama font disamakan dengan yang ditanam di Android dan iOS.
for (const [file, weight] of [
  [regular, "400"],
  [bold, "700"],
] as const) {
  const face = new FontFace("Plus Jakarta Sans", `url(${Asset.fromModule(file).uri})`, { weight });
  document.fonts.add(face);
  void face.load();
}
