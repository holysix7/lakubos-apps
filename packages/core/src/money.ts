/** Semua uang disimpan sebagai bilangan bulat rupiah. Jangan pakai desimal. */
export function assertRupiah(value: number, label = "Nominal"): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} harus bilangan bulat dan tidak boleh minus`);
  }
  return value;
}

/** 15000 → "15.000" */
export function formatNumber(value: number): string {
  const sign = value < 0 ? "-" : "";
  return sign + String(Math.abs(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** 15000 → "Rp15.000" */
export function formatRupiah(value: number): string {
  return value < 0 ? `-Rp${formatNumber(-value)}` : `Rp${formatNumber(value)}`;
}

/** "Rp15.000" → 15000. Input kosong dianggap 0. */
export function parseRupiah(text: string): number {
  const digits = text.replace(/\D/g, "").slice(0, 12);
  return digits === "" ? 0 : Number(digits);
}
