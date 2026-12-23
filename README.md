# Lakubos

Aplikasi kasir buat toko retail kecil. Bisa jualan tanpa internet, lalu sync ke dashboard web.

**Mulai dari sini:** [Jalanin](#jalanin) · [Proses bisnis](#proses-bisnis) · [Cara kerja data](#cara-kerja-data) · [Database web](#database-web) · [Belum ada](#belum-ada) · [Sebelum rilis](#sebelum-rilis)

## Isi repo

| Folder                | Isi                                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `apps/mobile`         | App kasir: Expo, Expo Router, Uniwind (Tailwind 4), TanStack Query dan Form, SQLite, RevenueCat                  |
| `apps/web`            | Dashboard owner dan API: React Router (framework mode), Tailwind 4, TanStack Query dan Table, Postgres (Drizzle) |
| `packages/design`     | Warna dan daftar ikon yang dipakai web dan mobile                                                                |
| `packages/core`       | Hitungan total, kas shift, role, isi paket, struk                                                                |
| `packages/schema`     | Bentuk data API (Zod), dipakai HP dan server                                                                     |
| `packages/api-client` | Pemanggil API buat HP                                                                                            |

## Jalanin

Butuh Node 22.13 ke atas, pnpm (`npm install -g pnpm`), Postgres 14 ke atas, dan Android Studio buat build lokal.

```bash
pnpm install

# Terminal 1: web + API di http://localhost:5173
cp apps/web/.env.example apps/web/.env   # cek DATABASE_URL
pnpm db:migrate                           # buat database dan tabel
pnpm db:seed                              # opsional, isi toko contoh
pnpm web

# Terminal 2: app Android
cp apps/mobile/.env.example apps/mobile/.env.local
pnpm mobile:android
```

Build pertama agak lama. Setelah terpasang di HP/emulator, cukup `pnpm mobile`.
App ini butuh development build. Jangan pakai Expo Go, karena RevenueCat tidak jalan penuh di sana.

Pakai HP asli? Pastikan satu WiFi dengan laptop. Alamat server mengikuti IP laptop secara otomatis selama `EXPO_PUBLIC_API_URL` kosong.
Untuk build rilis, isi `EXPO_PUBLIC_API_URL` dengan alamat HTTPS.

Masuk di HP: daftar di web, lihat kode warung di halaman **HP kasir**, lalu isi kode itu di app dengan username `owner` dan PIN yang dibuat saat daftar. Kasir ditambah di halaman **Pengguna**.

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

## Proses bisnis

### Siapa melakukan apa

| Yang dilakukan                       | Kasir | Admin | Owner |
| ------------------------------------ | :---: | :---: | :---: |
| Buka shift, jualan, kas masuk/keluar |  Ya   |  Ya   |  Ya   |
| Tutup shift sendiri                  |  Ya   |  Ya   |  Ya   |
| Tutup shift orang lain               |   -   |  Ya   |  Ya   |
| Menyetujui pembatalan transaksi      |   -   |  Ya   |  Ya   |
| Kelola produk, stok, dan harga modal |   -   |  Ya   |  Ya   |
| Laporan dan laba di HP               |   -   |   -   |  Ya   |
| Kelola pengguna (di web), beli Pro   |   -   |   -   |  Ya   |

Daftar ini diatur di `packages/core/src/roles.ts`. Dashboard web cuma untuk owner. Produk dan stok bisa diubah di web maupun di HP.

### Login di web dan di HP

|                   | App kasir di HP                                                    | Dashboard web                     |
| ----------------- | ------------------------------------------------------------------ | --------------------------------- |
| Dipakai oleh      | Owner, admin, kasir                                                | Owner                             |
| Pertama kali      | Kode warung, username, PIN. Butuh internet                         | Daftar di `/register`             |
| Berikutnya        | Pilih nama, lalu PIN 6 angka. Bisa offline                         | Email dan password, sesi 14 hari  |
| Kalau salah terus | Offline 5 kali: tunggu 30 detik. Online 10 kali: maksimal 15 menit | 10 kali: tunggu maksimal 15 menit |
| Akunnya dibuat    | Akun owner saat daftar, sisanya oleh owner di halaman **Pengguna** | Saat daftar                       |

- Server adalah sumber utama akun dan PIN. Daftar pengguna turun ke HP tiap sync, tanpa hash PIN.
- Tiap orang butuh internet saat pertama kali masuk di sebuah HP. Setelah PIN-nya dibenarkan server, HP menyimpan hash-nya sendiri untuk login offline.
- PIN dari owner cuma sementara dan wajib diganti saat masuk pertama kali.
- Kalau PIN direset atau akun dinonaktifkan di web, HP baru tahu saat online.

### Satu hari di warung

```mermaid
flowchart TD
    A([Buka app]) --> B{HP ini sudah masuk ke warung?}
    B -- Belum --> C[Isi kode warung, username, PIN]
    C --> C2{PIN sementara?}
    C2 -- Ya --> C3[Buat PIN sendiri]
    C2 -- Tidak --> E
    C3 --> E
    B -- Sudah --> D[Login: pilih nama, isi PIN]
    D --> E{Ada shift yang buka?}
    E -- Tidak --> F[Buka shift: hitung modal kas awal]
    F --> G
    E -- Ya --> G[Jualan]
    G --> H[Transaksi tunai]
    H --> G
    G --> I[Kas masuk/keluar, misalnya beli plastik]
    I --> G
    G --> J[Batalkan transaksi yang salah]
    J --> G
    G --> K[Tutup shift: hitung uang di laci]
    K --> L{Uangnya cocok?}
    L -- Cocok --> N([Shift terkunci])
    L -- Selisih --> M[Hitung ulang atau tulis catatan]
    M --> N
```

- Cuma ada satu shift yang buka di satu HP. Pengguna boleh berganti di tengah shift, dan tiap transaksi mencatat siapa kasirnya.
- Kasir menghitung uang tanpa melihat angka sistem. Selisih baru muncul setelah angka dimasukkan.

> Kas seharusnya = modal awal + penjualan tunai + kas masuk − kas keluar

### Satu transaksi, dari keranjang sampai struk

```mermaid
flowchart TD
    A[Cari atau scan produk] --> B[Masuk keranjang, maksimal sebanyak stok]
    B --> C[Layar Bayar: uang diterima dan diskon]
    C --> D[Tekan Terima uang]
    D --> E{Lolos semua cek?}
    E -- Tidak --> X[Tampilkan alasannya, tidak ada yang tersimpan]
    X --> C
    E -- Ya --> F[(Simpan ke SQLite sekaligus)]
    F --> G[Bunyi Laku, Bos! dan tampilkan kembalian]
    G --> H[Bagikan struk]
    G --> I[Transaksi baru]
    F -. di belakang layar .-> J[Sync ke server]
```

Yang dicek sebelum disimpan:

1. Pengguna masih aktif dan boleh jualan.
2. Ada shift yang buka dan keranjang tidak kosong.
3. Semua produk masih dijual dan stoknya cukup.
4. Total sama dengan yang dilihat kasir. Kalau harga berubah di tengah jalan, transaksi ditahan.
5. Diskon tidak lebih besar dari belanjaan dan uang yang diterima cukup.

Kasir tidak menunggu internet. Transaksi selesai begitu tersimpan di HP.

### Status transaksi

```mermaid
stateDiagram-v2
    state "PAID (lunas)" as PAID
    state "VOID (dibatalkan)" as VOID
    [*] --> PAID: Uang diterima
    PAID --> VOID: Alasan + PIN owner/admin, shift masih buka
    PAID --> [*]: Shift ditutup, tidak bisa diubah lagi
    VOID --> [*]: Stok kembali, tidak dihitung di omzet
```

## Cara kerja data

### Gambaran besar

```mermaid
flowchart LR
    subgraph HP["HP kasir (apps/mobile)"]
        UI[Layar] --> DATA[Aturan bisnis<br/>src/data]
        DATA --> LOCAL[(SQLite<br/>data toko)]
        DATA --> OUT[(SQLite<br/>antrean outbox)]
        OUT --> SYNC[services/sync]
    end
    subgraph SERVER["Server (apps/web)"]
        API[routes/api] --> LIB[lib/*.server.ts]
        WEB[routes/protected] --> LIB
        LIB --> PG[(Postgres)]
    end
    SYNC -- "HTTPS + token HP" --> API
    BROWSER[Browser owner] -- "cookie sesi" --> WEB
    HP -. beli Pro .-> RC[RevenueCat]
    RC -- webhook --> API
```

- **SQLite di HP adalah sumber utama untuk kasir.** Semua layar kasir membaca dan menulis ke sana, bukan ke server.
- **Postgres adalah salinan di server** untuk dashboard owner. Browser tidak lewat `/api`, tapi langsung lewat `loader` dan `action`.
- Transaksi dan shift mengalir dari HP ke server. Produk dan stok mengalir dua arah. Nama warung, daftar pengguna, dan status paket turun dari server ke HP.

### Dari tombol Bayar sampai dashboard owner

```mermaid
sequenceDiagram
    actor K as Kasir
    participant App as App kasir
    participant DB as SQLite HP
    participant API as Server
    participant PG as Postgres
    actor O as Owner di browser

    K->>App: Terima uang
    rect rgba(120, 160, 120, 0.15)
        Note over App,DB: Satu transaksi SQLite, berhasil semua atau batal semua
        App->>DB: Simpan transaksi dan itemnya
        App->>DB: Kurangi stok, catat mutasi SALE
        App->>DB: Tambah event SALE_CREATED ke outbox
    end
    App-->>K: Laku, Bos! + kembalian
    App->>DB: Ambil event PENDING, maksimal 100
    App->>API: POST /api/sync
    API->>PG: Cek token HP, ketahui tokonya
    loop Tiap event, satu transaksi Postgres
        API->>PG: Catat ID event, lewati kalau sudah ada
        API->>API: Validasi dan hitung ulang total
        API->>PG: Simpan data dan mutasi stok
    end
    API-->>App: Hasil per event
    App->>DB: Tandai SENT atau REJECTED
    App->>API: GET /api/store
    API-->>App: Pengguna, paket, dan versi katalog
    opt Versi katalog berubah
        App->>API: GET /api/catalog, 200 produk per halaman
    end
    O->>API: Minta data terbaru tiap 10 detik
    API-->>O: Omzet dan transaksi baru
```

### Antrean outbox

```mermaid
flowchart LR
    A[Data ditulis ke SQLite] --> P[PENDING]
    P --> K{Kirim ke server}
    K -- Offline atau server error --> P
    K -- ACCEPTED atau DUPLICATE --> S[SENT]
    K -- Datanya salah --> R[REJECTED]
```

Sync berjalan sendiri setelah HP masuk ke warung, yaitu:

- setelah buka/tutup shift, transaksi, pembatalan, dan perubahan produk atau stok
- tiap 1 menit, saat app dibuka, dan saat app kembali ke layar
- saat tombol **Muat ulang** di kanan atas atau **Sync sekarang** di **Lainnya → Status sync** ditekan

| Event           | Kapan dibuat                          | Yang dilakukan server                         |
| --------------- | ------------------------------------- | --------------------------------------------- |
| `PRODUCT_SAVED` | Produk ditambah atau diubah           | Simpan versi terbaru produk                   |
| `STOCK_MOVED`   | Stok awal, barang masuk, hitung ulang | Catat mutasi stok                             |
| `SHIFT_OPENED`  | Buka shift                            | Catat shift dan modal awal                    |
| `SALE_CREATED`  | Transaksi lunas                       | Hitung ulang total, simpan, catat stok keluar |
| `SALE_VOIDED`   | Transaksi dibatalkan                  | Ubah jadi VOID, catat stok kembali            |
| `SHIFT_CLOSED`  | Tutup shift                           | Simpan kas seharusnya, kas dihitung, catatan  |

Bentuk tiap event ada di `packages/schema/src/index.ts`.

**Produk dan stok yang turun ke HP:**

- HP mengunduh katalog cuma kalau versinya berubah sejak sync terakhir, 200 produk per permintaan, lalu menerapkannya sekaligus.
- Stok di HP = stok di server + perubahan di HP yang belum terkirim. Jadi penjualan offline tidak hilang.
- Produk yang diubah di HP tapi belum terkirim tidak ditimpa. Kalau produk yang sama diubah di web dan HP, yang terakhir sampai ke server yang berlaku.

**Foto produk (opsional):**

- Produk tanpa foto memakai gambar default. Di HP, gambar default juga tampil kalau fotonya belum terunduh dan HP sedang offline.
- Foto dikecilkan di HP atau browser sebelum dikirim, lalu dibuat ulang oleh server jadi WebP, sisi terpanjang 512 px. File asli tidak pernah disimpan, jadi metadata seperti lokasi GPS ikut hilang.
- Server cuma menerima JPG, PNG, dan WebP, maksimal 8 MB dan 25 megapiksel, 200 foto per 15 menit per warung.
- Isinya di tabel `product_images`, dan cuma bisa dibuka dengan sesi owner atau token HP warung itu. Kalau jumlahnya sudah besar, pindahkan ke object storage. Yang berubah cuma `apps/web/app/lib/images.server.ts`.
- Mengirim foto butuh internet. Kalau gagal, produknya tetap tersimpan.

**Yang tidak dikirim ke server:** rincian kas masuk/keluar, dan pengaturan HP. Data ini hilang kalau HP hilang.

### Kalau ada yang tidak beres

| Kejadian                                   | Yang terjadi                                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Internet mati                              | Kasir tetap jualan. Event menunggu di outbox dan dikirim berurutan saat online                         |
| Tombol bayar tertekan dua kali             | ID transaksi sudah dibuat sejak keranjang dimulai, jadi tetap satu transaksi                           |
| Terkirim, tapi jawaban server tidak sampai | HP mengirim ulang, server mengenali ID event dan menjawab `DUPLICATE`                                  |
| Satu event datanya salah                   | Cuma event itu yang ditolak, yang lain tetap masuk. Alasannya tampil di menu Sync                      |
| Server atau Postgres mati                  | Event tetap `PENDING` dan dicoba lagi                                                                  |
| HP dikeluarkan dari web                    | HP harus login lagi ke warung yang sama. Data dan antrean tetap ada                                    |
| HP hilang atau rusak                       | Produk dan stok turun ke HP baru setelah login. Riwayat transaksi yang sudah ter-sync tetap ada di web |

Event `REJECTED` tidak dikirim ulang otomatis. Artinya data di HP dan server berbeda, jadi penyebabnya perlu dicek.

### Login pertama di HP

```mermaid
sequenceDiagram
    actor K as Owner atau kasir
    participant H as App kasir
    participant S as Server

    K->>H: Kode warung, username, PIN
    H->>S: POST /api/login
    alt Warung masih dipakai di HP lain
        S-->>H: Nama HP lama dan kapan terakhir sync
        K->>H: Setuju mengeluarkan HP lama
        H->>S: POST /api/login lagi, dengan persetujuan
    end
    S-->>H: Token HP, pengguna, dan paket
    H->>H: Simpan token di SecureStore
    opt PIN masih sementara
        K->>H: PIN baru
        H->>S: POST /api/pin/change
    end
    H->>S: Kirim antrean yang belum terkirim
```

- Server cuma menyimpan hash token. Dari token itu server tahu data yang masuk milik toko mana, jadi HP tidak bisa memilih toko sendiri.
- HP yang sudah berisi data satu warung harus keluar dulu sebelum login ke warung lain, supaya datanya tidak tercampur.
- Setelah login, produk dan stok langsung diunduh.
- **Keluar dari warung** (di menu Lainnya atau layar pilih nama) mengirim sisa data, melepas HP dari server, lalu mengosongkan HP. Ditolak kalau shift masih buka atau ada data yang belum terkirim.
- Transaksi di HP lama yang belum terkirim tidak ikut pindah.

### Langganan Pro

```mermaid
sequenceDiagram
    actor O as Owner
    participant H as App kasir
    participant R as Play Store + RevenueCat
    participant S as Server

    O->>H: Pilih paket di Lakubos Pro
    H->>R: Bayar atas nama ID toko
    R-->>H: Pembelian berhasil
    H->>H: Pro langsung aktif di HP
    R->>S: Webhook dengan secret
    S->>S: Simpan status langganan toko
    H->>S: GET /api/store tiap sync
    S-->>H: Status terbaru
```

- HP harus sudah masuk ke warung, karena langganan menempel ke toko, bukan ke orang.
- Saat offline, Pro tetap jalan sampai 3 hari setelah masa berlakunya habis.
- Kalau langganan habis, toko turun ke Free. Jualan dan data lama tetap bisa dipakai, tapi menambah produk atau kasir di atas batas Free ditolak.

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
- Grafik di Ringkasan dijumlahkan per tanggal oleh Postgres menurut zona waktu warung, maksimal 92 hari. Transaksi yang dibatalkan tidak dihitung.
- Daftar produk dan transaksi dibagi 20 baris per halaman. Halaman, urutan, dan pencarian ada di URL dan dikerjakan Postgres. Di HP, daftar dibaca dari SQLite 20 baris per 20 baris saat digulir. Pencarian produk jalan 300 ms setelah berhenti mengetik.
- Halaman lain (produk, HP kasir) cukup pakai `loader` dan `action`. Jangan pakai React Query untuk data yang tidak perlu update sendiri.

## Database web

Tabel didefinisikan di `apps/web/app/lib/schema.server.ts` dan dikelompokkan per schema Postgres:

| Schema        | Tabel                                           |
| ------------- | ----------------------------------------------- |
| `identity`    | `stores`, `owners`, `staff`, `devices`          |
| `inventory`   | `products`, `product_images`, `stock_movements` |
| `pos`         | `shifts`, `sales`, `sale_items`                 |
| `billing`     | `subscriptions`                                 |
| `integration` | `sync_events`, `webhook_events`                 |

- **Mengubah tabel**: edit file schema, jalankan `pnpm db:generate --name nama_perubahan`, cek SQL-nya di `apps/web/db/migrations`, lalu `pnpm db:migrate`. Migration yang sudah dirilis jangan diedit.
- **Data contoh**: `pnpm db:seed` membuat ulang satu toko Pro dan satu toko Free. Toko lain tidak disentuh, dan cuma bisa ke database lokal. Akunnya ada di `apps/web/db/seed.ts`.
- **Tes**: unit test memakai PGlite, jadi tidak butuh server Postgres. `test:e2e` memakai database `lakubos_e2e`, bisa diganti lewat `E2E_DATABASE_URL`.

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
- **Lebih dari satu HP per toko**: satu warung baru bisa memakai satu HP kasir.
- **Riwayat transaksi dan shift di HP baru**: cuma produk dan stok yang turun dari server.
- **Tombol Lupa PIN di HP**: sekarang kasir minta langsung ke owner, lalu owner mereset PIN di web.
- QRIS, retur, pajak, dan supplier.
- Kas masuk/keluar belum tampil satu per satu di web. Hasil akhirnya sudah masuk di selisih shift.

## Sebelum rilis

- `id.lakubos.app` di `apps/mobile/app.json` tidak bisa diganti setelah app terbit di Play Store.
- `SESSION_SECRET` wajib diisi di production.
- Isi `DATABASE_URL` dengan Postgres production dan nyalakan backup otomatisnya.
- Jalankan `pnpm db:migrate` tiap deploy, sebelum server versi baru menyala. Server tidak menjalankannya sendiri.
- Taruh server dan database di region yang sama, karena satu kali sync berisi banyak query.
