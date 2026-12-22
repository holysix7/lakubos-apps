import { Alert, Platform } from "react-native";
import { UserError } from "../data/context";

export function showError(error: unknown) {
  if (!(error instanceof UserError)) console.error(error);
  const message = error instanceof UserError ? error.message : "Ada yang salah. Coba lagi.";
  // Alert bawaan React Native tidak menampilkan apa-apa di browser.
  if (Platform.OS === "web") window.alert(message);
  else Alert.alert("Belum berhasil", message);
}
