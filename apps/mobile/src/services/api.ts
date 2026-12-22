import { ApiError, createApiClient } from "@lakubos/api-client";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { UserError } from "../data/context";
import { deviceToken } from "./device-token";

/** Saat development, server web dianggap jalan di laptop yang sama dengan Metro. IP laptop boleh berubah. */
function devUrl(): string | undefined {
  if (!__DEV__) return undefined;
  const host = Platform.OS === "web" ? location.hostname : Constants.expoConfig?.hostUri?.split(":")[0];
  return host && `http://${host}:5173`;
}

export const webUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, "") || devUrl();

export function api(token?: string | null) {
  if (!webUrl) throw new UserError("Alamat server belum diatur. Isi EXPO_PUBLIC_API_URL, lalu build ulang.");
  return createApiClient({ baseUrl: webUrl, token: token ?? undefined });
}

export const pairedApi = async () => api(await deviceToken.get());

/** Ubah error jaringan dan server jadi pesan yang bisa dibaca kasir. */
export function rethrow(error: unknown, offline: string): never {
  if (error instanceof UserError) throw error;
  if (error instanceof ApiError) throw new UserError(error.message);
  if (__DEV__) console.warn(`Gagal menghubungi ${webUrl}`, error);
  throw new UserError(offline);
}
