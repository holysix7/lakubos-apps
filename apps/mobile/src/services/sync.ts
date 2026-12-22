import { ApiError, createApiClient } from "@lakubos/api-client";
import * as SecureStore from "expo-secure-store";
import { type Ctx, UserError } from "../data/context";
import { pushOutbox } from "../data/outbox";
import { getSetting, saveServerEntitlement, setSetting } from "../data/settings";

const TOKEN = "lakubos.deviceToken";
const baseUrl = process.env.EXPO_PUBLIC_API_URL;

export const syncConfigured = Boolean(baseUrl);

export async function isPaired(): Promise<boolean> {
  return (await SecureStore.getItemAsync(TOKEN)) !== null;
}

export async function pair(ctx: Ctx, code: string, deviceName: string): Promise<void> {
  if (!baseUrl) throw new UserError("Alamat server belum diisi");
  const result = await createApiClient({ baseUrl }).pair(code, deviceName).catch(rethrow);
  const known = await getSetting(ctx, "remoteStoreId");
  if (known && known !== result.storeId) {
    throw new UserError("Data di HP ini milik toko lain. Pakai kode dari toko yang sama.");
  }
  await setSetting(ctx, "remoteStoreId", result.storeId);
  await SecureStore.setItemAsync(TOKEN, result.token);
}

let running: Promise<void> | undefined;

/** Tidak melakukan apa-apa kalau HP belum terhubung. Panggilan bersamaan digabung jadi satu. */
export function syncNow(ctx: Ctx): Promise<void> {
  running ??= run(ctx).finally(() => {
    running = undefined;
  });
  return running;
}

async function run(ctx: Ctx): Promise<void> {
  const token = await SecureStore.getItemAsync(TOKEN);
  if (!baseUrl || !token) return;
  const api = createApiClient({ baseUrl, token });
  try {
    await pushOutbox(ctx, api.sync);
    await saveServerEntitlement(ctx, await api.entitlement());
    await setSetting(ctx, "lastSyncAt", ctx.now().toISOString());
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      await SecureStore.deleteItemAsync(TOKEN);
      throw new UserError("HP ini sudah diputus dari toko. Hubungkan lagi pakai kode baru.");
    }
    rethrow(error);
  }
}

function rethrow(error: unknown): never {
  if (error instanceof UserError) throw error;
  if (error instanceof ApiError) throw new UserError(error.message);
  throw new UserError("Tidak bisa terhubung ke server. Data tetap aman di HP.");
}
