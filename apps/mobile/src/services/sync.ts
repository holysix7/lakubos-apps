import { type ApiClient, ApiError } from "@lakubos/api-client";
import type { CatalogPage } from "@lakubos/schema";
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
    const { catalogVersion, ...snapshot } = await client.store();
    const outdated = catalogVersion !== (await getSetting(ctx, "catalogVersion"));
    const items = outdated ? await downloadCatalog(client) : [];
    // HP bisa login ulang selagi sync lama masih jalan. Jawaban untuk token lama diabaikan.
    if ((await deviceToken.get()) !== token) return;
    await applySnapshot(ctx, snapshot);
    if (outdated) await applyCatalog(ctx, { version: catalogVersion, items });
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

/** Diunduh per halaman, tapi diterapkan sekaligus supaya kasir tidak melihat katalog setengah jadi. */
async function downloadCatalog(client: ApiClient): Promise<CatalogPage["items"]> {
  const items: CatalogPage["items"] = [];
  let after: string | null = null;
  do {
    const page: CatalogPage = await client.catalog(after);
    items.push(...page.items);
    after = page.next;
  } while (after);
  return items;
}
