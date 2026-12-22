import { UserError } from "../data/context";
import { notify } from "./dialog";

export function showError(error: unknown) {
  if (!(error instanceof UserError)) console.error(error);
  notify("Belum berhasil", error instanceof UserError ? error.message : "Ada yang salah. Coba lagi.");
}
