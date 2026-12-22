import { formatNumber } from "./money";

export interface ReceiptData {
  storeName: string;
  number: string;
  dateText: string;
  cashier: string;
  items: Array<{ name: string; qty: number; price: number }>;
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  change: number;
  voided?: boolean;
  branding: boolean;
}

function twoColumns(left: string, right: string, width: number): string {
  const space = width - right.length - 1;
  const l = left.length > space ? left.slice(0, Math.max(0, space)) : left;
  return l + " ".repeat(Math.max(1, width - l.length - right.length)) + right;
}

function center(text: string, width: number): string {
  const t = text.slice(0, width);
  return " ".repeat(Math.floor((width - t.length) / 2)) + t;
}

function wrap(text: string, width: number): Array<string> {
  const out: Array<string> = [];
  for (let rest = text.trim(); rest.length > 0; ) {
    if (rest.length <= width) {
      out.push(rest);
      break;
    }
    const cut = rest.lastIndexOf(" ", width);
    const at = cut > 0 ? cut : width;
    out.push(rest.slice(0, at));
    rest = rest.slice(at).trimStart();
  }
  return out;
}

/** 32 kolom = kertas 58 mm, 48 kolom = kertas 80 mm. */
export function receiptLines(r: ReceiptData, width: 32 | 48 = 32): Array<string> {
  const line = "-".repeat(width);
  const out = [
    ...wrap(r.storeName, width).map((l) => center(l, width)),
    line,
    `No   : ${r.number}`,
    `Tgl  : ${r.dateText}`,
    `Kasir: ${r.cashier}`.slice(0, width),
    line,
  ];
  if (r.voided) out.push(center("*** DIBATALKAN ***", width), line);
  for (const item of r.items) {
    out.push(...wrap(item.name, width));
    out.push(
      twoColumns(`  ${item.qty} x ${formatNumber(item.price)}`, formatNumber(item.qty * item.price), width),
    );
  }
  out.push(line);
  if (r.discount > 0) {
    out.push(twoColumns("Subtotal", formatNumber(r.subtotal), width));
    out.push(twoColumns("Diskon", `-${formatNumber(r.discount)}`, width));
  }
  out.push(twoColumns("TOTAL", formatNumber(r.total), width));
  out.push(twoColumns("Tunai", formatNumber(r.paid), width));
  out.push(twoColumns("Kembali", formatNumber(r.change), width));
  out.push(line, center("Terima kasih", width));
  if (r.branding) out.push(center("Laku, Bos!", width), center("Dicatat pakai Lakubos", width));
  return out;
}

/** Byte ESC/POS buat printer thermal. Karakter di luar ASCII diganti "?". */
export function encodeEscPos(lines: ReadonlyArray<string>): Uint8Array {
  const bytes: Array<number> = [0x1b, 0x40]; // reset printer
  for (const line of lines) {
    for (const char of line) {
      const code = char.codePointAt(0) ?? 0x3f;
      bytes.push(code >= 0x20 && code < 0x7f ? code : 0x3f);
    }
    bytes.push(0x0a);
  }
  bytes.push(0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x01); // maju kertas, potong
  return Uint8Array.from(bytes);
}
