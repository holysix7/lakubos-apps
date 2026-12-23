import { randomUUID } from "node:crypto";
import { createApiClient } from "@lakubos/api-client";
import type { SyncEvent } from "@lakubos/schema";
import { expect, test } from "@playwright/test";
import sharp from "sharp";

/** Event yang sama seperti yang dikirim HP kasir: dua produk, dua transaksi, satu dibatalkan. */
function dayOfSales(): Array<SyncEvent> {
  const at = new Date().toISOString();
  const shiftId = randomUUID();
  const kopi = { id: randomUUID(), name: "Kopi Susu", price: 15000, cost: 8000 };
  const beras = { id: randomUUID(), name: "Beras 5 kg", price: 78000, cost: 71000 };
  const product = (p: typeof kopi): SyncEvent => ({
    id: randomUUID(),
    type: "PRODUCT_SAVED",
    payload: { ...p, sku: null, active: true },
  });
  const sale = (id: string, number: string, p: typeof kopi, qty: number): SyncEvent => ({
    id: randomUUID(),
    type: "SALE_CREATED",
    payload: {
      id,
      number,
      shiftId,
      cashierName: "Siti",
      discount: 0,
      total: p.price * qty,
      paid: p.price * qty,
      createdAt: at,
      items: [{ id: randomUUID(), productId: p.id, name: p.name, price: p.price, cost: p.cost, qty }],
    },
  });
  const wrongSale = randomUUID();
  return [
    product(kopi),
    product(beras),
    {
      id: randomUUID(),
      type: "SHIFT_OPENED",
      payload: { id: shiftId, cashierName: "Siti", openingCash: 100000, openedAt: at },
    },
    sale(randomUUID(), "0001", kopi, 3),
    sale(wrongSale, "0002", beras, 1),
    {
      id: randomUUID(),
      type: "SALE_VOIDED",
      payload: { saleId: wrongSale, reason: "Salah input", approvedBy: "Fikri", voidedAt: at },
    },
    {
      id: randomUUID(),
      type: "SHIFT_CLOSED",
      payload: { shiftId, expectedCash: 145000, countedCash: 144000, note: "Kembalian salah", closedAt: at },
    },
  ];
}

test("halaman toko butuh login", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email").fill("tidak@ada.id");
  await page.getByLabel("Password").fill("salah-semua");
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page.getByRole("alert")).toHaveText("Email atau password salah");
});

test("semua route protected menolak yang belum login", async ({ request }) => {
  const paths = [
    "/dashboard",
    "/sales",
    "/products",
    "/devices",
    "/sales.csv",
    "/live/dashboard",
    "/live/sales",
  ];
  for (const path of paths) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(302);
    expect(res.headers().location, path).toBe("/login");
  }
  const action = await request.post("/devices", { maxRedirects: 0 });
  expect(action.status()).toBe(302);
  expect(action.headers().location).toBe("/login");
});

test("daftar, hubungkan HP, terima data, lalu naik ke Pro", async ({ page, request, baseURL }) => {
  test.setTimeout(90_000);
  await page.goto("/register");
  await page.getByLabel("Nama toko").fill("Toko Berkah");
  await page.getByLabel("Nama kamu").fill("Fikri");
  await page.getByLabel(/^PIN 6 angka/).fill("123456");
  await page.getByLabel("Email").fill(`${randomUUID()}@contoh.id`);
  await page.getByLabel(/^Password/).fill("rahasia-banget");
  await page.getByRole("button", { name: "Daftar" }).click();
  await expect(page.getByText("Belum ada HP kasir yang terhubung.")).toBeVisible();

  // Yang sudah login tidak perlu melihat halaman public lagi.
  for (const path of ["/login", "/register"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/dashboard$/);
  }

  await page.getByRole("link", { name: "Hubungkan HP pertama" }).click();
  const storeCode = await page.getByTestId("store-code").innerText();
  expect(storeCode).toMatch(/^BERKAH\d{4}$/);

  await page.getByRole("link", { name: "Pengguna" }).first().click();
  await page.getByLabel("Nama").fill("Siti");
  await page.getByLabel("Username").fill("Siti");
  await page.getByRole("button", { name: "Tambah" }).click();
  await expect(page.getByText("PIN sementara untuk Siti")).toBeVisible();
  const pin = await page.getByTestId("new-pin").innerText();

  // Kasir masuk di HP: dari sini semua permintaan memakai token HP itu.
  const { token, snapshot, mustChangePin } = await createApiClient({ baseUrl: baseURL! }).login({
    storeCode,
    username: "siti",
    pin,
    deviceName: "HP depan",
    knownStoreId: null,
    replaceDevice: false,
  });
  expect(mustChangePin).toBe(true);
  const storeId = snapshot.store.id;
  const api = createApiClient({ baseUrl: baseURL!, token });

  await page.getByRole("button", { name: "Reset PIN Siti" }).click();
  await expect(page.getByTestId("new-pin")).not.toHaveText(pin);
  const siti = (await api.store()).staff.find((member) => member.username === "siti")!;
  expect(siti.pinVersion).toBe(2);
  await expect(api.verifyPin(siti.id, pin)).rejects.toMatchObject({ status: 403 });
  const newPin = await page.getByTestId("new-pin").innerText();
  await api.changePin(siti.id, newPin, "222222");
  expect(await api.verifyPin(siti.id, "222222")).toEqual({ mustChangePin: false, pinVersion: 3 });

  // Dashboard sudah terbuka duluan, lalu HP mengirim data. Angkanya harus berubah tanpa refresh.
  await page.getByRole("link", { name: "Ringkasan" }).click();
  const today = page.getByRole("region", { name: "Hari ini" });
  await expect(today.getByText("Rp0", { exact: true })).toBeVisible();
  await expect(page.getByText("Belum ada penjualan di rentang tanggal ini.").first()).toBeVisible();
  const { results } = await api.sync(dayOfSales());
  expect(results.every((result) => result.status === "ACCEPTED")).toBe(true);
  await expect(today.getByText("Rp45.000", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/1 transaksi, 3 barang laku, laba kotor Rp21\.000/)).toBeVisible();
  await expect(page.getByRole("cell", { name: "-Rp1.000" })).toBeVisible();

  // Grafik per tanggal: ganti ukuran, ganti rentang, lalu buka transaksi dari batangnya.
  const chart = page.getByRole("figure");
  const bars = chart.getByRole("link");
  await expect(bars).toHaveCount(7);
  await expect(bars.last()).toHaveAccessibleName(/: Rp45\.000$/);
  await page.getByRole("button", { name: /^Laba kotor/ }).click();
  await expect(bars.last()).toHaveAccessibleName(/: Rp21\.000$/);
  await page.getByRole("link", { name: "30 hari" }).click();
  await expect(bars).toHaveCount(30);
  await bars.last().focus();
  await page.keyboard.press("ArrowLeft");
  await expect(bars.nth(28)).toBeFocused();
  await page.getByText("Lihat angka per tanggal").click();
  await expect(page.getByRole("cell", { name: "Rp21.000" })).toBeVisible();
  await page.getByLabel("Dari tanggal").fill("2020-01-01");
  await page.getByRole("button", { name: "Lihat", exact: true }).click();
  await expect(bars).toHaveCount(92);
  await expect(page.getByText(/^Maksimal 92 hari/)).toBeVisible();
  await bars.last().click();
  await expect(page).toHaveURL(/\/sales\?day=/);
  await expect(page.getByRole("cell", { name: "0001" })).toBeVisible();

  await page.getByRole("link", { name: "Produk" }).click();
  const firstProduct = page.getByRole("row").nth(1);
  await page.getByRole("button", { name: "Harga jual" }).click();
  await expect(firstProduct).toContainText("Beras 5 kg");
  await page.getByRole("button", { name: "Harga jual" }).click();
  await expect(firstProduct).toContainText("Kopi Susu");

  // Produk yang ditambah dan diubah di web ikut turun ke HP.
  await page.getByRole("link", { name: "Tambah produk" }).click();
  await page.getByLabel("Nama produk").fill("Teh Botol");
  await page.getByLabel(/^SKU/).fill("8991");
  await page.getByLabel("Harga modal (Rp)").fill("3000");
  await page.getByLabel("Harga jual (Rp)").fill("5000");
  await page.getByLabel("Stok awal").fill("24");
  const photo = await sharp({ create: { width: 2400, height: 1600, channels: 3, background: "#c33" } })
    .jpeg()
    .toBuffer();
  await page.getByLabel(/^Foto/).setInputFiles({ name: "teh.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(page.getByRole("button", { name: "Hapus foto" })).toBeVisible();
  await page.getByRole("button", { name: "Simpan" }).click();
  await page.getByRole("link", { name: "Teh Botol" }).click();
  await page.getByLabel("Jumlah").fill("6");
  await page.getByRole("button", { name: "Ubah stok" }).click();
  await expect(page.getByText("Stok sekarang: 30")).toBeVisible();
  const { items } = await api.catalog(null);
  const { catalogVersion } = await api.store();

  // Perubahan dari HP muncul setelah tombol muat ulang ditekan, tanpa membuka ulang halaman.
  const stock = items.find((item) => item.name === "Teh Botol")!;
  const createdAt = new Date().toISOString();
  const move = {
    id: randomUUID(),
    productId: stock.id,
    type: "PURCHASE" as const,
    qty: 1,
    note: "",
    createdAt,
  };
  await page.getByRole("link", { name: "Produk", exact: true }).click();
  const row = page.getByRole("row").filter({ hasText: "Teh Botol" });
  await expect(row).toContainText("30");
  await api.sync([{ id: randomUUID(), type: "STOCK_MOVED", payload: move }]);
  await page.getByRole("button", { name: "Muat ulang" }).click();
  await expect(row).toContainText("31");
  await page.getByRole("link", { name: "Teh Botol" }).click();
  expect(items.find((item) => item.name === "Teh Botol")).toMatchObject({ stock: 30, price: 5000 });
  expect((await api.store()).catalogVersion).not.toBe(catalogVersion);

  // Fotonya tampil di web, terkirim ke HP, dan tidak bisa dibuka tanpa login.
  const { id: tehId, imageId } = items.find((item) => item.name === "Teh Botol")!;
  const shown = page.locator(`img[src="/images/${imageId}"]`);
  await expect(shown).toBeVisible();
  expect(await shown.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(512);
  const forPhone = (headers: Record<string, string>) => request.get(`/api/images/${imageId}`, { headers });
  expect((await forPhone({})).status()).toBe(401);
  expect((await forPhone({ Authorization: `Bearer ${token}` })).headers()["content-type"]).toBe("image/webp");
  expect((await request.get(`/images/${imageId}`, { maxRedirects: 0 })).status()).toBe(302);
  await expect(
    api.setProductImage(tehId, Buffer.from("bukan foto").toString("base64")),
  ).rejects.toMatchObject({
    status: 400,
  });
  await page.getByRole("button", { name: "Hapus foto" }).click();
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByRole("link", { name: "Teh Botol" })).toBeVisible();
  await expect(page.locator("main img")).toHaveCount(0);

  // Daftar panjang dibagi per halaman, dan pencarian menjangkau semua halaman.
  const many = Array.from({ length: 60 }, (_, i) => ({
    id: randomUUID(),
    type: "PRODUCT_SAVED" as const,
    payload: { id: randomUUID(), sku: null, name: `Zat ${i + 1}`, price: 100, cost: 50, active: true },
  }));
  await api.sync(many);
  await page.getByRole("button", { name: "Muat ulang" }).click();
  await expect(page.getByText(/^1–20 dari 6\d$/)).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(21);
  await page.getByRole("link", { name: "Berikutnya" }).click();
  await expect(page.getByText(/^21–40 dari 6\d$/)).toBeVisible();
  // Mengetik empat huruf cuma sekali bertanya ke server, dan kembali ke halaman pertama.
  const searches: Array<string> = [];
  page.on("request", (sent) => {
    const url = new URL(sent.url());
    if (url.pathname.startsWith("/products") && url.searchParams.has("q")) searches.push(url.search);
  });
  await page.getByLabel("Cari produk").pressSequentially("teh ", { delay: 40 });
  await expect(page.getByRole("row")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Teh Botol" })).toBeVisible();
  expect(searches).toHaveLength(1);
  await expect(page.getByLabel("Cari produk")).toBeFocused();

  await page.getByRole("link", { name: "Transaksi" }).click();
  await expect(page.getByText("Batal: Salah input")).toBeVisible();
  await expect(page.getByText("Export CSV ada di Pro")).toBeVisible();
  expect((await page.request.get("/sales.csv")).status()).toBe(403);

  const event = {
    id: randomUUID(),
    type: "INITIAL_PURCHASE",
    event_timestamp_ms: Date.now(),
    app_user_id: storeId,
    entitlement_ids: ["pro"],
    expiration_at_ms: Date.now() + 60_000,
  };
  const webhook = (secret: string) =>
    request.post("/webhooks/revenuecat", { headers: { Authorization: secret }, data: { event } });
  expect((await webhook("salah")).status()).toBe(401);
  expect((await webhook("playwright")).status()).toBe(200);

  // Tombol export muncul sendiri setelah Pro aktif.
  await expect(page.getByRole("link", { name: "Export CSV" })).toBeVisible({ timeout: 15_000 });
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toMatch(/^lakubos-.*\.csv$/);

  await page.getByRole("link", { name: "Ringkasan" }).click();
  await page.route("**/live/**", (route) => route.abort());
  await expect(page.getByRole("status")).toContainText("Koneksi putus", { timeout: 15_000 });
  await expect(today.getByText("Rp45.000", { exact: true })).toBeVisible();
  await page.unroute("**/live/**");

  // HP keluar dari warung: tokennya langsung mati.
  await api.logout();
  await expect(api.store()).rejects.toMatchObject({ status: 401 });

  // Sesi habis di tengah jalan: kembali ke halaman login, bukan diam dengan data lama.
  await page.context().clearCookies();
  await expect(page).toHaveURL(/\/login$/, { timeout: 20_000 });
});
