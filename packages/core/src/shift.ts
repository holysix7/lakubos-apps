export interface ShiftCash {
  openingCash: number;
  cashSales: number;
  cashIn: number;
  cashOut: number;
  /** Selalu 0 sampai fitur retur dibuat. */
  cashRefunds?: number;
}

/** modal awal + penjualan tunai + kas masuk − refund tunai − kas keluar */
export function expectedCash(s: ShiftCash): number {
  return s.openingCash + s.cashSales + s.cashIn - (s.cashRefunds ?? 0) - s.cashOut;
}

export function cashDifference(expected: number, counted: number): number {
  return counted - expected;
}
