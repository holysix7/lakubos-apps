import { expect, type Page, test } from "@playwright/test";

/** Layar sebelumnya tetap ada di bawah tumpukan navigasi, jadi ambil yang terlihat paling atas. */
const button = (page: Page, name: string | RegExp) =>
  page
    .getByRole("button", { name, exact: typeof name === "string" })
    .filter({ visible: true })
    .last();
const input = (page: Page, label: string) =>
  page.getByLabel(label, { exact: true }).filter({ visible: true }).last();
const text = (page: Page, value: string | RegExp) => page.getByText(value).filter({ visible: true }).last();
const openTab = (page: Page, name: string) => page.getByRole("tab", { name }).click();

async function enterPin(page: Page, pin: string) {
  for (const digit of pin) await button(page, digit).click();
}

const STORE_ID = "0b0e7a52-5a43-4c5c-9f0e-6f1f3c1f0a01";
const OWNER = { id: "0b0e7a52-5a43-4c5c-9f0e-6f1f3c1f0a02", username: "owner", name: "Fikri", role: "OWNER" };
const SITI = { id: "0b0e7a52-5a43-4c5c-9f0e-6f1f3c1f0a03", username: "siti", name: "Siti", role: "CASHIER" };

const PHOTO_ID = "0b0e7a52-5a43-4c5c-9f0e-6f1f3c1f0a05";
/** PNG 1x1. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/** Pengganti server di tes ini. Server aslinya dites di apps/web. */
async function fakeServer(page: Page) {
  const server = {
    online: true,
    deviceRemoved: false,
    usedElsewhere: false,
    staff: [
      { ...OWNER, pin: "123456", pinVersion: 1, active: true, mustChangePin: false },
      { ...SITI, pin: "111111", pinVersion: 1, active: true, mustChangePin: true },
    ],
    synced: [] as Array<string>,
    photos: [] as Array<string | null>,
    catalog: null as null | { version: string; items: Array<Record<string, unknown>> },
  };
  const snapshot = () => ({
    store: { id: STORE_ID, name: "Toko Berkah", code: "BERKAH2718" },
    staff: server.staff.map(({ pin, mustChangePin, ...member }) => member),
    entitlement: { plan: "FREE", expiresAt: null },
  });
  await page.route("**/api/**", async (route) => {
    if (!server.online) return route.abort();
    const reply = (status: number, json: unknown) => route.fulfill({ status, json });
    const path = new URL(route.request().url()).pathname;
    const body = route.request().postDataJSON();
    if (path === "/api/login") {
      const member = server.staff.find((s) => s.username === body.username && s.pin === body.pin);
      if (body.storeCode !== "BERKAH2718" || !member) return reply(401, { error: "Salah" });
      if (server.usedElsewhere && !body.replaceDevice) {
        return reply(409, { error: "Warung ini masih dipakai di HP lama.", code: "DEVICE_EXISTS" });
      }
      server.deviceRemoved = false;
      const { id: staffId, mustChangePin } = member;
      return reply(200, { token: "token", staffId, mustChangePin, snapshot: snapshot() });
    }
    if (server.deviceRemoved) return reply(401, { error: "HP ini belum terhubung" });
    if (path === "/api/store") {
      return reply(200, { ...snapshot(), catalogVersion: server.catalog?.version ?? "kosong" });
    }
    if (path === "/api/catalog") {
      // Dua per tiga katalog dulu, sisanya di halaman kedua.
      const items = server.catalog?.items ?? [];
      const cut = Math.ceil((items.length * 2) / 3);
      const second = new URL(route.request().url()).searchParams.has("after");
      if (second) return reply(200, { items: items.slice(cut), next: null });
      return reply(200, { items: items.slice(0, cut), next: cut < items.length ? STORE_ID : null });
    }
    if (path.startsWith("/api/images/")) {
      return route.fulfill({ contentType: "image/png", body: PNG });
    }
    if (path.endsWith("/image")) {
      server.photos.push(body.image);
      return reply(200, { imageId: body.image && PHOTO_ID });
    }
    if (path === "/api/logout") {
      server.deviceRemoved = true;
      return reply(200, { ok: true });
    }
    if (path === "/api/sync") {
      server.synced.push(...body.events.map((event: { type: string }) => event.type));
      const results = body.events.map((event: { id: string }) => ({ id: event.id, status: "ACCEPTED" }));
      return reply(200, { results });
    }
    const member = server.staff.find((s) => s.id === body.staffId);
    if (!member || member.pin !== (body.pin ?? body.currentPin)) return reply(403, { error: "PIN salah" });
    if (path === "/api/pin/change") {
      Object.assign(member, { pin: body.newPin, pinVersion: member.pinVersion + 1, mustChangePin: false });
    }
    return reply(200, { pinVersion: member.pinVersion, mustChangePin: member.mustChangePin });
  });
  return server;
}

async function fillLogin(page: Page, username: string, pin: string) {
  await input(page, "Kode warung").fill("berkah2718");
  await input(page, "Username").fill(username);
  await input(page, "PIN 6 angka").fill(pin);
  await button(page, "Masuk").click();
}

async function loginOwner(page: Page) {
  const server = await fakeServer(page);
  await page.goto("/");
  await fillLogin(page, "owner", "123456");
  await expect(text(page, "Halo, Fikri")).toBeVisible();
  return server;
}

async function addProduct(page: Page, product: { name: string; cost: string; price: string; stock: string }) {
  await openTab(page, "Produk");
  await button(page, "Tambah produk").click();
  await input(page, "Nama produk").fill(product.name);
  await input(page, "Harga modal (Rp)").fill(product.cost);
  await input(page, "Harga jual (Rp)").fill(product.price);
  await input(page, "Stok awal").fill(product.stock);
  await button(page, "Simpan").click();
  await expect(button(page, new RegExp(`^${product.name}`))).toBeVisible();
}

test("form login menunjukkan kesalahan di kolomnya", async ({ page }) => {
  await fakeServer(page);
  await page.goto("/");
  await fillLogin(page, "x", "12");
  await expect(text(page, /Username 3-20 karakter/)).toBeVisible();
  await expect(text(page, "PIN harus 6 angka")).toBeVisible();
});

test("satu hari jualan: buka shift, jualan, batalkan, laporan, tutup shift", async ({ page }) => {
  const server = await loginOwner(page);
  await input(page, "Modal kas awal (Rp)").fill("100000");
  await button(page, "Buka shift").click();
  await expect(text(page, /Belum ada produk/)).toBeVisible();
  await addProduct(page, { name: "Kopi Susu", cost: "8000", price: "15000", stock: "20" });
  await addProduct(page, { name: "Indomie Goreng", cost: "2800", price: "3500", stock: "20" });

  await openTab(page, "Jualan");
  await button(page, /^Kopi Susu, Rp/).click();
  await button(page, /^Kopi Susu, Rp/).click();
  await button(page, /^Indomie Goreng, Rp/).click();
  await button(page, /Bayar Rp33\.500/).click();
  await expect(button(page, "Terima uang")).toBeDisabled();
  await page.getByRole("radio", { name: "Rp50.000" }).click();
  await button(page, "Terima uang").dblclick();
  await expect(text(page, "Kembalian Rp16.500")).toBeVisible();

  await button(page, "Transaksi baru").click();
  await expect(button(page, /^Kopi Susu, Rp15\.000, stok 18/)).toBeVisible();

  await button(page, /^Indomie Goreng, Rp/).click();
  await button(page, /Bayar Rp3\.500/).click();
  await page.getByRole("radio", { name: "Uang pas" }).click();
  await button(page, "Terima uang").click();
  await button(page, "Batalkan transaksi").click();
  await input(page, "Alasan dibatalkan").fill("Salah input");
  await input(page, "PIN yang menyetujui").fill("123456");
  await button(page, "Batalkan transaksi").click();
  await expect(text(page, "Dibatalkan: Salah input")).toBeVisible();
  await button(page, "Transaksi baru").click();
  await expect(button(page, /^Indomie Goreng, Rp3\.500, stok 19/)).toBeVisible();

  await openTab(page, "Laporan");
  await expect(text(page, "Laba kotor Rp14.700")).toBeVisible();

  await openTab(page, "Lainnya");
  await button(page, /^Tutup shift/).click();
  await input(page, "Uang di laci (Rp)").fill("133500");
  await button(page, "Tutup shift").click();
  await openTab(page, "Jualan");
  await expect(text(page, "Halo, Fikri")).toBeVisible();
  // Semuanya terkirim sendiri, tanpa menekan tombol sync.
  await expect.poll(() => server.synced).toContain("SHIFT_CLOSED");
  expect(server.synced.filter((type) => type === "SALE_CREATED")).toHaveLength(2);
});

test("kasir ganti PIN sementara, lalu bisa masuk tanpa internet", async ({ page }) => {
  const server = await loginOwner(page);
  await openTab(page, "Lainnya");
  await button(page, "Ganti pengguna").click();
  await button(page, /^Siti/).click();
  await enterPin(page, "111111");
  await input(page, "PIN baru").fill("222222");
  await input(page, "Ulangi PIN baru").fill("222222");
  await button(page, "Simpan PIN").click();
  await expect(text(page, "Halo, Siti")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Laporan" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Produk" })).toHaveCount(0);
  await openTab(page, "Lainnya");
  await expect(text(page, "Siti, Kasir")).toBeVisible();
  await expect(page.getByText("Lakubos Pro").filter({ visible: true })).toHaveCount(0);

  server.online = false;
  await page.reload();
  await button(page, /^Siti/).click();
  await enterPin(page, "222222");
  await expect(text(page, "Halo, Siti")).toBeVisible();
});

test("pindah HP harus disetujui, dan HP yang dikeluarkan tidak kehilangan data", async ({ page }) => {
  const server = await fakeServer(page);
  server.usedElsewhere = true;
  await page.goto("/");
  await fillLogin(page, "owner", "123456");
  await expect(text(page, "Warung ini masih dipakai di HP lama.")).toBeVisible();
  await button(page, "Keluarkan HP lama dan masuk di sini").click();
  await expect(text(page, "Halo, Fikri")).toBeVisible();

  server.deviceRemoved = true;
  await input(page, "Modal kas awal (Rp)").fill("50000");
  await button(page, "Buka shift").click();
  await expect(text(page, /HP ini sudah dikeluarkan dari Toko Berkah/)).toBeVisible();
  await expect(text(page, /Ada 1 data di HP ini yang belum terkirim/)).toBeVisible();
  expect(server.synced).toEqual([]);

  server.usedElsewhere = false;
  await fillLogin(page, "owner", "123456");
  await expect(text(page, /Belum ada produk/)).toBeVisible();
  await expect.poll(() => server.synced).toEqual(["SHIFT_OPENED"]);
});

test("akun yang dinonaktifkan owner langsung keluar setelah sync", async ({ page }) => {
  const server = await loginOwner(page);
  server.staff[1]!.mustChangePin = false;
  await openTab(page, "Lainnya");
  await button(page, "Ganti pengguna").click();
  await button(page, /^Siti/).click();
  await enterPin(page, "111111");
  await expect(text(page, "Halo, Siti")).toBeVisible();
  server.staff[1]!.active = false;
  await button(page, "Buka shift").click();
  await expect(text(page, "Siapa yang jaga?")).toBeVisible();
  await expect(button(page, /^Siti/)).toHaveCount(0);
});

test("produk dari web muncul di HP, dan harga di bawah modal minta konfirmasi", async ({ page }) => {
  const server = await fakeServer(page);
  const id = "0b0e7a52-5a43-4c5c-9f0e-6f1f3c1f0a04";
  const product = {
    id,
    sku: null,
    name: "Teh Botol",
    price: 5000,
    cost: 3000,
    active: true,
    stock: 30,
    imageId: null,
  };
  server.catalog = { version: "v1", items: [product] };
  await page.goto("/");
  await fillLogin(page, "owner", "123456");
  await openTab(page, "Produk");
  await expect(button(page, /^Teh Botol/)).toBeVisible();

  let question = "";
  page.on("dialog", (dialog) => {
    question = dialog.message();
    void dialog.accept();
  });
  await addProduct(page, { name: "Obral", cost: "2000", price: "1000", stock: "3" });
  expect(question).toContain("Harga jual di bawah modal");
  await expect.poll(() => server.synced).toEqual(["PRODUCT_SAVED", "STOCK_MOVED"]);
});

test("keluar dari warung mengosongkan HP, tapi tidak saat ada data yang belum aman", async ({ page }) => {
  const server = await loginOwner(page);
  const dialogs: Array<string> = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    void dialog.accept();
  });
  await input(page, "Modal kas awal (Rp)").fill("50000");
  await button(page, "Buka shift").click();
  await openTab(page, "Lainnya");
  await button(page, "Keluar dari warung").click();
  await expect.poll(() => dialogs.at(-1)).toContain("Tutup shift dulu");

  await button(page, /^Tutup shift/).click();
  await input(page, "Uang di laci (Rp)").fill("50000");
  await button(page, "Tutup shift").click();
  await expect.poll(() => server.synced).toContain("SHIFT_CLOSED");
  server.online = false;
  await button(page, "Keluar dari warung").click();
  await expect.poll(() => dialogs.at(-1)).toMatch(/Tidak bisa terhubung|Butuh internet/);

  server.online = true;
  await button(page, "Keluar dari warung").click();
  await expect(text(page, /Masuk ke warung kamu/)).toBeVisible();
  await expect(input(page, "Kode warung")).toHaveValue("");
  await page.reload();
  await fillLogin(page, "owner", "123456");
  await expect(text(page, "Halo, Fikri")).toBeVisible();
});

test("foto produk boleh kosong, dikirim saat disimpan, dan produk aman kalau fotonya gagal", async ({
  page,
}) => {
  const server = await loginOwner(page);
  await addProduct(page, { name: "Tanpa Foto", cost: "1000", price: "2000", stock: "3" });
  expect(server.photos).toEqual([]);

  const choose = async () => {
    const chooser = page.waitForEvent("filechooser");
    await button(page, "Pilih dari galeri").click();
    await (await chooser).setFiles({ name: "foto.png", mimeType: "image/png", buffer: PNG });
    await expect(button(page, "Hapus foto")).toBeVisible();
  };
  await button(page, /^Tanpa Foto/).click();
  await choose();
  await button(page, "Simpan").click();
  await expect.poll(() => server.photos.length).toBe(1);
  // Yang dikirim JPEG hasil kompres, bukan file PNG aslinya.
  expect(server.photos[0]).toMatch(/^\/9j\//);

  let message = "";
  page.on("dialog", (dialog) => {
    message = dialog.message();
    void dialog.accept();
  });
  await expect(button(page, "Tambah produk")).toBeVisible();
  await button(page, "Tambah produk").click();
  await choose();
  await input(page, "Nama produk").fill("Offline");
  await input(page, "Harga jual (Rp)").fill("2000");
  server.online = false;
  await button(page, "Simpan").click();
  await expect(button(page, /^Offline/)).toBeVisible();
  expect(message).toContain("Produk tersimpan, fotonya belum");
});

test("tombol muat ulang mengambil produk terbaru dan memberi tahu kalau offline", async ({ page }) => {
  const server = await loginOwner(page);
  await openTab(page, "Produk");
  await expect(text(page, "Belum ada produk.")).toBeVisible();
  const id = "0b0e7a52-5a43-4c5c-9f0e-6f1f3c1f0a04";
  const product = { id, sku: null, name: "Teh Botol", price: 5000, cost: 3000, active: true, stock: 30 };
  server.catalog = { version: "v1", items: [{ ...product, imageId: null }] };
  await button(page, "Muat ulang").click();
  await expect(button(page, /^Teh Botol/)).toBeVisible();

  let message = "";
  page.on("dialog", (dialog) => {
    message = dialog.message();
    void dialog.accept();
  });
  server.online = false;
  await button(page, "Muat ulang").click();
  await expect.poll(() => message).toContain("Tidak bisa terhubung");
});

test("produk yang banyak dimuat bertahap saat digulir", async ({ page }) => {
  const server = await fakeServer(page);
  const items = Array.from({ length: 70 }, (_, i) => ({
    id: `0b0e7a52-5a43-4c5c-9f0e-6f1f3c1f1${String(i).padStart(3, "0")}`,
    sku: null,
    name: `Barang ${String(i + 1).padStart(3, "0")}`,
    price: 1000,
    cost: 500,
    active: true,
    stock: 5,
    imageId: null,
  }));
  server.catalog = { version: "v1", items };
  await page.goto("/");
  await fillLogin(page, "owner", "123456");
  await openTab(page, "Produk");
  await expect(button(page, /^Barang 001/)).toBeVisible();
  await expect(page.getByText("Barang 070")).toHaveCount(0);
  await button(page, /^Barang 003/).hover();
  await expect(async () => {
    await page.mouse.wheel(0, 2500);
    await expect(button(page, /^Barang 070/)).toBeVisible({ timeout: 300 });
  }).toPass({ timeout: 15_000 });
  await input(page, "Cari di daftar produk").pressSequentially("ng 042", { delay: 40 });
  await expect(button(page, /^Barang 070/)).toHaveCount(0);
  await expect(button(page, /^Barang 042/)).toBeVisible();
});
