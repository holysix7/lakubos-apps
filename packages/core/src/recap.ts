import { formatRupiah } from "./money";

export interface Recap {
  storeName: string;
  dateText: string;
  itemsSold: number;
  transactions: number;
  revenue: number;
  topProduct: string | null;
}

/** Teks buat di-share. Omzet disembunyikan kecuali owner memilih menampilkannya. */
export function recapText(r: Recap, showRevenue = false): string {
  const lines = [
    `Hari ini laku ${r.itemsSold}, Bos! 🎉`,
    `${r.storeName}, ${r.dateText}`,
    `${r.transactions} transaksi`,
  ];
  if (r.topProduct) lines.push(`Paling laris: ${r.topProduct}`);
  if (showRevenue) lines.push(`Omzet: ${formatRupiah(r.revenue)}`);
  lines.push("", "Dicatat pakai Lakubos");
  return lines.join("\n");
}
