/** Garis bantu di angka bulat, selalu lewat nol. Nilainya bilangan bulat, jadi jaraknya paling kecil 1. */
export function niceTicks(values: Array<number>, target = 4): Array<number> {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const rough = Math.max(1, (high - low) / target);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
  const first = Math.floor(low / step);
  const last = Math.max(first + 1, Math.ceil(high / step));
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}

const UNITS = [
  [1_000_000_000, "M"],
  [1_000_000, "jt"],
  [1_000, "rb"],
] as const;

/** 1500000 → "1,5 jt" */
export function compactNumber(value: number): string {
  const unit = UNITS.find(([size]) => Math.abs(value) >= size);
  if (!unit) return String(value);
  return `${String(Math.round((value / unit[0]) * 100) / 100).replace(".", ",")} ${unit[1]}`;
}
