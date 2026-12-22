import { ApiError } from "@lakubos/api-client";
import type { ApiErrorCode } from "@lakubos/schema";
import Constants from "expo-constants";
import { type Ctx, UserError } from "../data/context";
import { getSetting, saveServerEntitlement, setSetting } from "../data/settings";
import { requireNothingUnsent, wipeStore } from "../data/store";
import { applySnapshot, findUser, hasLocalPin, savePin, type User, verifyPin } from "../data/users";
import { api, pairedApi, rethrow } from "./api";
import { deviceToken } from "./device-token";
import { clearPhotoCache } from "./photo";
import { syncNow } from "./sync";

const NEEDS_INTERNET = "Butuh internet untuk ini. Cek koneksi, lalu coba lagi.";
const DEVICE_EXISTS: ApiErrorCode = "DEVICE_EXISTS";

export interface SignedIn {
  user: User;
  /** PIN dari owner cuma sementara dan harus diganti dulu. */
  mustChangePin: boolean;
}

async function signedIn(ctx: Ctx, userId: string, mustChangePin: boolean): Promise<SignedIn> {
  const user = await findUser(ctx, userId);
  if (!user) throw new UserError("Akun ini sudah tidak aktif");
  return { user, mustChangePin };
}

/**
 * Login pertama di HP ini, sekaligus menghubungkannya ke warung.
 * Hasil berupa teks = warung masih dipakai di HP lain, dan pengguna harus setuju dulu.
 */
export async function activateDevice(
  ctx: Ctx,
  input: { storeCode: string; username: string; pin: string; replaceDevice: boolean },
): Promise<SignedIn | string> {
  try {
    const result = await api(await deviceToken.get()).login({
      ...input,
      deviceName: Constants.deviceName?.slice(0, 80) || "HP kasir",
      knownStoreId: await getSetting(ctx, "remoteStoreId"),
    });
    await deviceToken.set(result.token);
    await applySnapshot(ctx, result.snapshot);
    await saveServerEntitlement(ctx, result.snapshot.entitlement);
    await setSetting(ctx, "disconnected", "0");
    if (!result.mustChangePin) {
      const { pinVersion } = result.snapshot.staff.find((s) => s.id === result.staffId)!;
      await savePin(ctx, result.staffId, input.pin, pinVersion);
    }
    return await signedIn(ctx, result.staffId, result.mustChangePin);
  } catch (error) {
    if (error instanceof ApiError && error.code === DEVICE_EXISTS) return error.message;
    rethrow(error, NEEDS_INTERNET);
  }
}

/** Login harian. Internet cuma dibutuhkan kalau orang ini belum pernah masuk di HP ini. */
export async function signIn(ctx: Ctx, userId: string, pin: string): Promise<SignedIn> {
  if (await hasLocalPin(ctx, userId)) {
    return { user: await verifyPin(ctx, userId, pin), mustChangePin: false };
  }
  try {
    const { mustChangePin, pinVersion } = await (await pairedApi()).verifyPin(userId, pin);
    if (!mustChangePin) await savePin(ctx, userId, pin, pinVersion);
    return await signedIn(ctx, userId, mustChangePin);
  } catch (error) {
    rethrow(error, "Login pertama di HP ini butuh internet. Cek koneksi, lalu coba lagi.");
  }
}

export async function changePin(ctx: Ctx, userId: string, currentPin: string, newPin: string): Promise<void> {
  try {
    const { pinVersion } = await (await pairedApi()).changePin(userId, currentPin, newPin);
    await savePin(ctx, userId, newPin, pinVersion);
  } catch (error) {
    rethrow(error, NEEDS_INTERNET);
  }
}

/** Keluar dari warung: kirim sisa data, lepas HP dari server, lalu kosongkan HP. */
export async function leaveStore(ctx: Ctx): Promise<void> {
  try {
    await syncNow(ctx);
    await requireNothingUnsent(ctx.db);
    await (await pairedApi()).logout();
  } catch (error) {
    rethrow(error, NEEDS_INTERNET);
  }
  await deviceToken.clear();
  await wipeStore(ctx, { discardUnsent: false });
  await clearPhotoCache();
}

/** Untuk HP yang sudah dikeluarkan. Tidak ada lagi jalan mengirim datanya tanpa login ulang ke warung itu. */
export async function forgetStore(ctx: Ctx): Promise<void> {
  await deviceToken.clear();
  await wipeStore(ctx, { discardUnsent: true });
  await clearPhotoCache();
}
