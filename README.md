# Lakubos

Aplikasi kasir buat toko retail kecil. Bisa jualan tanpa internet, lalu sync ke dashboard web.

## Isi repo

| Folder                | Isi                                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `apps/mobile`         | App kasir: Expo, Expo Router, Uniwind (Tailwind 4), TanStack Query dan Form, SQLite, RevenueCat                  |
| `apps/web`            | Dashboard owner dan API: React Router (framework mode), Tailwind 4, TanStack Query dan Table, SQLite bawaan Node |
| `packages/design`     | Warna dan daftar ikon yang dipakai web dan mobile                                                                |
| `packages/core`       | Hitungan total, kas shift, role, isi paket, struk                                                                |
| `packages/schema`     | Bentuk data API (Zod), dipakai HP dan server                                                                     |
| `packages/api-client` | Pemanggil API buat HP                                                                                            |

## Jalanin

Butuh Node 22.13 ke atas, pnpm (`npm install -g pnpm`), dan Android Studio buat build lokal.

```bash
pnpm install

# Terminal 1: web + API di http://localhost:5173
cp apps/web/.env.example apps/web/.env
pnpm web --host

# Terminal 2: app Android
cp apps/mobile/.env.example apps/mobile/.env.local
pnpm mobile:android
```

Build pertama agak lama. Setelah terpasang di HP/emulator, cukup `pnpm mobile`.
App ini butuh development build. Jangan pakai Expo Go, karena RevenueCat tidak jalan penuh di sana.

Pakai HP asli? Ganti `EXPO_PUBLIC_API_URL` ke `http://<IP laptop>:5173`, satu WiFi.
Untuk build rilis, alamatnya harus HTTPS.

Hubungkan HP ke web: daftar di web → **HP kasir** → **Buat kode** → di app buka **Lainnya → Sync ke web**.

## Cek kode

```bash
pnpm lint          # Biome: lint + format
pnpm format        # perbaiki otomatis
pnpm typecheck
pnpm test          # unit test
pnpm exec playwright install chromium   # sekali saja
pnpm test:e2e      # Playwright
```

Playwright tidak bisa mengendalikan app Android. Untuk mobile, yang dites adalah app yang sama versi browser.
Kamera, suara, printer, dan pembelian Pro tetap harus dites di HP.

## Atomic design

Kedua app memakai susunan yang sama di folder `components`:

| Lapisan     | Isi                                          | Contoh                                       |
| ----------- | -------------------------------------------- | -------------------------------------------- |
| `atoms`     | Elemen terkecil, tidak tahu soal bisnis      | `Button`, `Text`, `Icon`                     |
| `molecules` | Gabungan beberapa atom                       | `Field`, `ProductTile`, `PinPad`             |
| `organisms` | Bagian layar yang membaca atau mengubah data | `CheckoutForm`, `SalesTable`                 |
| `templates` | Kerangka layar tanpa isi                     | `ScreenTemplate`, `ProtectedTemplate`        |
| pages       | File route                                   | `apps/mobile/src/app`, `apps/web/app/routes` |

Import cuma boleh ke lapisan yang lebih rendah. Pengecualiannya: organism yang satu layar penuh boleh memakai template.

## Grup route di web

Grup diatur di `apps/web/app/routes.ts` dan tidak mengubah URL.

| Grup               | Aturan                                                          |
| ------------------ | --------------------------------------------------------------- |
| `routes/public`    | Login dan daftar. Yang sudah login dialihkan ke `/dashboard`    |
| `routes/protected` | Wajib login. Data toko diambil dari `context.get(storeContext)` |
| `routes/api`       | Dipanggil HP kasir dan RevenueCat. Tiap route mengecek aksesnya |

Halaman di `protected` harus punya `loader`, supaya sesi tetap dicek saat pindah halaman di browser.

## Data di web

- `loader` mengisi data awal, jadi halaman langsung tampil dari server.
- React Query mengambil alih cache itu dan menyegarkan omzet serta transaksi hari ini tiap 10 detik lewat `/live/*`. Tab yang tidak dilihat berhenti meminta data.
- Halaman lain (produk, HP kasir) cukup pakai `loader` dan `action`. Jangan pakai React Query untuk data yang tidak perlu update sendiri.

## Ikon, warna, dan font

- **Warna**: ubah di `packages/design/theme.css`, langsung berlaku di web dan mobile.
- **Ikon**: tambah di `packages/design/icon-names.json`, jalankan `pnpm --filter @lakubos/design icons`, lalu restart Metro pakai `pnpm mobile --clear`. Cari nama ikon di https://icon-sets.iconify.design/solar.
- **Font**: Plus Jakarta Sans. Web memakai Fontsource. Mobile memakai file TTF dari `@expo-google-fonts`, karena Fontsource cuma menyediakan WOFF2 yang tidak didukung Android dan iOS. Mengubah font mobile butuh build ulang.

## Aturan yang dijaga kode

- Uang selalu bilangan bulat rupiah.
- Transaksi lunas tidak bisa diedit, cuma bisa di-void di shift yang sama dengan PIN owner/admin.
- Harga jual dan modal disalin ke item transaksi, jadi laporan lama tidak berubah.
- ID transaksi dibuat saat keranjang dimulai, jadi klik bayar dobel tidak jadi dua transaksi.
- Setiap perubahan data ditulis bareng antrean sync dalam satu transaksi SQLite.
- Server menghitung ulang total dan mengabaikan event yang dikirim dua kali.
- Role dicek di lapisan data, bukan cuma disembunyikan di layar.

## Nyalain langganan Pro

1. Buat produk langganan di Play Console, lalu sambungkan ke RevenueCat.
2. Buat entitlement dengan ID **`pro`** dan satu offering yang aktif.
3. Isi `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` di `apps/mobile/.env.local`.
4. Arahkan webhook RevenueCat ke `https://domain-kamu/webhooks/revenuecat`. Isi Authorization header-nya sama dengan `REVENUECAT_WEBHOOK_SECRET`.
5. Di RevenueCat, set restore behavior supaya pembelian tetap di App User ID asal. ID itu adalah ID toko.

Isi paket Free dan Pro diatur di `packages/core/src/plans.ts`.

## Belum ada

- **Printer thermal**: sekarang struk dibagikan sebagai teks. Encoder ESC/POS sudah ada di `packages/core/src/receipt.ts`, tinggal bikin driver di `apps/mobile/src/services/printer.ts`.
- **Lebih dari satu HP per toko**: sync masih satu arah, dari HP ke web. Produk dan stok belum turun ke HP lain.
- **Pulihkan data ke HP baru** dan **reset PIN**.
- QRIS, retur, pajak, dan supplier.
- Kas masuk/keluar belum tampil satu per satu di web. Hasil akhirnya sudah masuk di selisih shift.

## Sebelum rilis

- `id.lakubos.app` di `apps/mobile/app.json` tidak bisa diganti setelah app terbit di Play Store.
- `SESSION_SECRET` wajib diisi di production.
- Database web berupa satu file SQLite, jadi hosting-nya harus punya disk permanen dan backup.
