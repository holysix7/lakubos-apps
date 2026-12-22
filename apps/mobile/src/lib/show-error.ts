import { Alert } from "react-native";
import { UserError } from "../data/context";

export function showError(error: unknown) {
  if (!(error instanceof UserError)) console.error(error);
  Alert.alert("Belum berhasil", error instanceof UserError ? error.message : "Ada yang salah. Coba lagi.");
}
