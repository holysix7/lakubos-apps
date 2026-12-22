import { z } from "zod";

const id = z.uuid();
const rupiah = z.number().int().nonnegative().max(1_000_000_000_000);
const timestamp = z.iso.datetime();
const text = (max: number) => z.string().trim().min(1).max(max);

export const productPayload = z.object({
  id,
  sku: z.string().trim().max(64).nullable(),
  name: text(120),
  price: rupiah,
  cost: rupiah,
  active: z.boolean(),
});

export const salePayload = z.object({
  id,
  number: text(40),
  shiftId: id,
  cashierName: text(80),
  discount: rupiah,
  total: rupiah,
  paid: rupiah,
  createdAt: timestamp,
  items: z
    .array(
      z.object({
        id,
        productId: id,
        name: text(120),
        price: rupiah,
        cost: rupiah,
        qty: z.number().int().positive().max(100_000),
      }),
    )
    .min(1)
    .max(500),
});

export const saleVoidPayload = z.object({
  saleId: id,
  reason: text(200),
  approvedBy: text(80),
  voidedAt: timestamp,
});

/** Perubahan stok di luar penjualan. Penjualan dan void dihitung server sendiri. */
export const stockPayload = z.object({
  id,
  productId: id,
  type: z.enum(["INITIAL", "PURCHASE", "ADJUSTMENT"]),
  qty: z.number().int(),
  note: z.string().max(200),
  createdAt: timestamp,
});

export const shiftOpenPayload = z.object({
  id,
  cashierName: text(80),
  openingCash: rupiah,
  openedAt: timestamp,
});

export const shiftClosePayload = z.object({
  shiftId: id,
  expectedCash: z.number().int(),
  countedCash: rupiah,
  note: z.string().max(300),
  closedAt: timestamp,
});

const event = <T extends string, P extends z.ZodType>(type: T, payload: P) =>
  z.object({ id, type: z.literal(type), payload });

export const syncEvent = z.discriminatedUnion("type", [
  event("PRODUCT_SAVED", productPayload),
  event("STOCK_MOVED", stockPayload),
  event("SHIFT_OPENED", shiftOpenPayload),
  event("SHIFT_CLOSED", shiftClosePayload),
  event("SALE_CREATED", salePayload),
  event("SALE_VOIDED", saleVoidPayload),
]);
export type SyncEvent = z.infer<typeof syncEvent>;
export type SyncEventInput = SyncEvent extends infer E
  ? E extends SyncEvent
    ? Omit<E, "id">
    : never
  : never;

export const SYNC_BATCH_SIZE = 100;
/** Isi event divalidasi satu per satu di server, jadi satu event rusak tidak menahan yang lain. */
export const syncRequest = z.object({
  events: z.array(z.object({ id }).loose()).min(1).max(SYNC_BATCH_SIZE),
});

export const syncResponse = z.object({
  results: z.array(
    z.object({
      id,
      status: z.enum(["ACCEPTED", "DUPLICATE", "REJECTED"]),
      reason: z.string().optional(),
    }),
  ),
});
export type SyncResponse = z.infer<typeof syncResponse>;

export const staffRole = z.enum(["OWNER", "ADMIN", "CASHIER"]);
export const pin = z.string().regex(/^\d{6}$/, "PIN harus 6 angka");
export const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._]{3,20}$/, "Username 3-20 karakter: huruf, angka, titik, atau garis bawah");
export const storeCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{4,14}$/, "Kode warung tidak valid");

/** Akun yang boleh masuk di HP. Hash PIN tidak pernah ikut dikirim. */
export const staffMember = z.object({
  id,
  username: z.string(),
  name: z.string(),
  role: staffRole,
  active: z.boolean(),
  /** Naik tiap PIN diganti. Kalau beda dengan yang di HP, PIN lama di HP tidak berlaku lagi. */
  pinVersion: z.number().int(),
});
export type StaffMember = z.infer<typeof staffMember>;

/** Data yang turun dari server ke HP tiap sync. */
export const storeSnapshot = z.object({
  store: z.object({ id, name: z.string(), code: z.string() }),
  staff: z.array(staffMember),
  entitlement: z.object({ plan: z.enum(["FREE", "PRO"]), expiresAt: z.number().nullable() }),
});
export type StoreSnapshot = z.infer<typeof storeSnapshot>;

/** Produk diunduh bertahap, diurutkan menurut ID. `next` null = sudah habis. */
export const catalogPage = z.object({
  items: z.array(productPayload.extend({ stock: z.number().int(), imageId: id.nullable() })),
  next: id.nullable(),
});
export type CatalogPage = z.infer<typeof catalogPage>;

/** Jawaban tiap sync. Kalau `catalogVersion` beda dengan yang dipunya HP, HP mengunduh ulang katalognya. */
export const storeResponse = storeSnapshot.extend({ catalogVersion: z.string() });
export type StoreResponse = z.infer<typeof storeResponse>;

export const loginRequest = z.object({
  storeCode,
  username,
  pin,
  deviceName: text(80),
  /** Warung yang datanya sudah ada di HP ini, supaya data dua warung tidak tercampur. */
  knownStoreId: id.nullable(),
  /** true = pengguna setuju mengeluarkan HP yang lama. */
  replaceDevice: z.boolean(),
});
export type LoginRequest = z.input<typeof loginRequest>;
export const loginResponse = z.object({
  token: z.string(),
  staffId: id,
  mustChangePin: z.boolean(),
  snapshot: storeSnapshot,
});
export type LoginResponse = z.infer<typeof loginResponse>;

/** Foto dalam base64. null = hapus foto. */
export const productImageRequest = z.object({ image: z.base64().min(1).nullable() });
export const productImageResponse = z.object({ imageId: id.nullable() });
export type ProductImageResponse = z.infer<typeof productImageResponse>;

export const logoutResponse = z.object({ ok: z.literal(true) });
export type LogoutResponse = z.infer<typeof logoutResponse>;

export const verifyPinRequest = z.object({ staffId: id, pin });
export const verifyPinResponse = z.object({ mustChangePin: z.boolean(), pinVersion: z.number().int() });
export type VerifyPinResponse = z.infer<typeof verifyPinResponse>;

export const changePinRequest = z.object({ staffId: id, currentPin: pin, newPin: pin });
export const changePinResponse = z.object({ pinVersion: z.number().int() });
export type ChangePinResponse = z.infer<typeof changePinResponse>;

/** Kode error yang ditangani khusus oleh app. */
export type ApiErrorCode = "DEVICE_EXISTS";
