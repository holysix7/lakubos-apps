import { assertRupiah } from "./money";

export interface CartLine {
  price: number;
  qty: number;
}

export interface Totals {
  subtotal: number;
  discount: number;
  total: number;
}

/** Dipakai HP kasir dan server, supaya totalnya pasti sama. */
export function calculateTotals(lines: ReadonlyArray<CartLine>, discount = 0): Totals {
  let subtotal = 0;
  for (const line of lines) {
    assertRupiah(line.price, "Harga");
    if (!Number.isSafeInteger(line.qty) || line.qty <= 0) {
      throw new Error("Jumlah barang harus minimal 1");
    }
    subtotal += line.price * line.qty;
  }
  assertRupiah(subtotal, "Subtotal");
  assertRupiah(discount, "Diskon");
  if (discount > subtotal) throw new Error("Diskon lebih besar dari subtotal");
  return { subtotal, discount, total: subtotal - discount };
}

export function calculateChange(total: number, paid: number): number {
  assertRupiah(paid, "Uang diterima");
  if (paid < total) throw new Error("Uang yang diterima kurang");
  return paid - total;
}

const NOTES = [5_000, 10_000, 20_000, 50_000, 100_000];

/** Saran tombol uang tunai: uang pas, lalu pembulatan ke pecahan di atasnya. */
export function suggestCash(total: number): Array<number> {
  const options = new Set<number>([total]);
  for (const note of NOTES) options.add(Math.ceil(total / note) * note);
  return [...options]
    .filter((n) => n > 0)
    .sort((a, b) => a - b)
    .slice(0, 4);
}
