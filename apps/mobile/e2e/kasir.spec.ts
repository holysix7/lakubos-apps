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

async function setupStore(page: Page) {
  await page.goto("/");
  await input(page, "Nama toko").fill("Toko Berkah");
  await input(page, "Nama kamu (owner)").fill("Fikri");
  await input(page, "PIN 6 angka").fill("123456");
  await input(page, "Ulangi PIN").fill("123456");
  await button(page, "Buat toko").click();
  await expect(text(page, "Halo, Fikri")).toBeVisible();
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

test("form setup menunjukkan kesalahan di kolomnya", async ({ page }) => {
  await page.goto("/");
  await input(page, "Nama toko").fill("Toko Berkah");
  await input(page, "PIN 6 angka").fill("12");
  await button(page, "Buat toko").click();
  await expect(text(page, "Nama owner wajib diisi")).toBeVisible();
  await expect(text(page, "PIN harus 6 angka")).toBeVisible();
});

test("satu hari jualan: buka shift, jualan, batalkan, laporan, tutup shift", async ({ page }) => {
  await setupStore(page);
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
});

test("kasir tidak melihat menu owner, dan paket Free dibatasi satu kasir", async ({ page }) => {
  await setupStore(page);
  await openTab(page, "Lainnya");
  await button(page, /^Pengguna/).click();
  await input(page, "Nama").fill("Siti");
  await input(page, "PIN 6 angka").fill("222222");
  await button(page, "Tambah").click();
  await expect(button(page, "Hapus Siti")).toBeVisible();

  await page.goBack();
  await button(page, "Ganti pengguna").click();
  await button(page, /^Siti/).click();
  await enterPin(page, "222222");
  await expect(text(page, "Halo, Siti")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Laporan" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Produk" })).toHaveCount(0);
  await openTab(page, "Lainnya");
  await expect(text(page, "Siti, Kasir")).toBeVisible();
  await expect(page.getByText("Lakubos Pro").filter({ visible: true })).toHaveCount(0);
});
