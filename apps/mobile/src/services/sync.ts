import { ApiError } from "@lakubos/api-client";
import { type Ctx, UserError } from "../data/context";
import { pushOutbox } from "../data/outbox";
import { applyCatalog } from "../data/products";
import { getSetting, saveServerEntitlement, setSetting } from "../data/settings";
import { applySnapshot } from "../data/users";
import { api, rethrow, webUrl } from "./api";
import { deviceToken } from "./device-token";

let running: Promise<void> | undefined;

/** Tidak melakukan apa-apa kalau HP belum login ke warung. Panggilan bersamaan digabung jadi satu. */
export function syncNow(ctx: Ctx): Promise<void> {
  running ??= run(ctx).finally(() => {
    running = undefined;
  });
  return running;
}

async function run(ctx: Ctx): Promise<void> {
  const token = await deviceToken.get();
  if (!webUrl || !token) return;
  const client = api(token);
  try {
    await pushOutbox(ctx, client.sync);
    const { catalog, ...snapshot } = await client.store(await getSetting(ctx, "catalogVersion"));
    // HP bisa login ulang selagi sync lama masih jalan. Jawaban untuk token lama diabaikan.
    if ((await deviceToken.get()) !== token) return;
    await applySnapshot(ctx, snapshot);
    if (catalog) await applyCatalog(ctx, catalog);
    await saveServerEntitlement(ctx, snapshot.entitlement);
    await setSetting(ctx, "lastSyncAt", ctx.now().toISOString());
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      if ((await deviceToken.get()) !== token) return;
      await deviceToken.clear();
      await setSetting(ctx, "disconnected", "1");
      throw new UserError("HP ini sudah dikeluarkan dari warung. Masuk lagi untuk melanjutkan.");
    }
    rethrow(error, "Tidak bisa terhubung ke server. Data tetap aman di HP.");
  }
}
