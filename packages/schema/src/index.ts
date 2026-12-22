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

export const pairRequest = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{8}$/),
  deviceName: text(80),
});
export const pairResponse = z.object({ token: z.string(), storeId: id, storeName: z.string() });
export type PairResponse = z.infer<typeof pairResponse>;

export const entitlementResponse = z.object({
  plan: z.enum(["FREE", "PRO"]),
  expiresAt: z.number().nullable(),
});
export type EntitlementResponse = z.infer<typeof entitlementResponse>;
