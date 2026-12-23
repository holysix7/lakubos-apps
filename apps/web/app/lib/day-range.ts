const DAY_MS = 86_400_000;
export const RANGE_PRESETS = [7, 30, 90] as const;
export const MAX_RANGE_DAYS = 92;

export interface DayRange {
  from: string;
  to: string;
  /** Jumlah hari sampai hari ini. null = tanggalnya dipilih sendiri. */
  preset: number | null;
  /** Rentang yang diminta kepanjangan, jadi tanggal awalnya dimajukan. */
  clipped: boolean;
  /** Bentuk baku untuk URL dan kunci cache. */
  query: string;
}

const isDay = (value: string | null): value is string => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
};

export const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

export function daysBetween(from: string, to: string): Array<string> {
  const days: Array<string> = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

/** Tanggal yang tidak masuk akal diabaikan, karena URL bisa diketik siapa saja. */
export function parseRange(search: URLSearchParams, today: string): DayRange {
  const a = search.get("from");
  const b = search.get("to");
  if (isDay(a) && isDay(b)) {
    // Teks YYYY-MM-DD urut abjad sama dengan urut tanggal.
    const [start, end] = [a, b].sort() as [string, string];
    const to = [end, today].sort()[0]!;
    const wanted = [start, to].sort()[0]!;
    const earliest = addDays(to, 1 - MAX_RANGE_DAYS);
    const from = [wanted, earliest].sort()[1]!;
    return { from, to, preset: null, clipped: from !== wanted, query: `from=${from}&to=${to}` };
  }
  const preset = RANGE_PRESETS.find((days) => String(days) === search.get("range")) ?? RANGE_PRESETS[0];
  return { from: addDays(today, 1 - preset), to: today, preset, clipped: false, query: `range=${preset}` };
}

const WEEKDAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** "2026-12-22" → "Sel, 22 Des 2026" */
export function dayText(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "2026-12-22" → "22/12" */
export const shortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
