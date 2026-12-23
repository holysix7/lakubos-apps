import { type KeyboardEvent, useState } from "react";
import { Link } from "react-router";
import { compactNumber, niceTicks } from "~/lib/chart-scale";
import { dayText, shortDay } from "~/lib/day-range";

export interface DayValue {
  day: string;
  value: number;
}

const MAX_LABELS = 7;

/** Satu batang per tanggal. Batangnya membuka transaksi tanggal itu, panah kiri dan kanan untuk pindah. */
export function DayChart({
  label,
  data,
  format,
}: {
  label: string;
  data: Array<DayValue>;
  format: (value: number) => string;
}) {
  const [active, setActive] = useState<string | null>(null);
  const ticks = niceTicks(data.map((d) => d.value));
  const low = ticks[0]!;
  const span = ticks.at(-1)! - low;
  const percent = (value: number) => (value / span) * 100;
  const every = Math.ceil(data.length / MAX_LABELS);
  const last = data.length - 1;
  const activeIndex = data.findIndex((d) => d.day === active);
  const shown = data[activeIndex];
  // Cuma satu batang yang ikut urutan Tab, supaya 90 hari tidak jadi 90 kali Tab.
  const tabStop = activeIndex === -1 ? last : activeIndex;

  function move(event: KeyboardEvent<HTMLAnchorElement>) {
    const { currentTarget: bar, key } = event;
    const next =
      key === "ArrowLeft" ? bar.previousElementSibling : key === "ArrowRight" ? bar.nextElementSibling : null;
    if (!(next instanceof HTMLElement)) return;
    event.preventDefault();
    next.focus();
  }

  return (
    <figure className="p-4">
      <figcaption className="mb-6 font-semibold">{label} per hari</figcaption>
      <div className="flex gap-3 pb-7">
        <div className="relative w-14 shrink-0 text-muted text-xs tabular-nums" aria-hidden>
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 translate-y-1/2 whitespace-nowrap"
              style={{ bottom: `${percent(tick - low)}%` }}
            >
              {compactNumber(tick)}
            </span>
          ))}
        </div>
        <div className="relative h-56 min-w-0 flex-1">
          {ticks.map((tick) => (
            <div
              key={tick}
              className={`absolute inset-x-0 h-px ${tick === 0 ? "bg-muted" : "bg-line"}`}
              style={{ bottom: `${percent(tick - low)}%` }}
            />
          ))}
          {/* biome-ignore lint/a11y/noStaticElementInteractions: cuma menutup keterangan saat kursor pergi. */}
          <div className="absolute inset-0 flex" onMouseLeave={() => setActive(null)}>
            {data.map(({ day, value }, index) => (
              <Link
                key={day}
                to={`/sales?day=${day}`}
                aria-label={`${dayText(day)}: ${format(value)}`}
                tabIndex={index === tabStop ? 0 : -1}
                className="group relative min-w-0 flex-1"
                onMouseEnter={() => setActive(day)}
                onFocus={() => setActive(day)}
                onBlur={() => setActive(null)}
                onKeyDown={move}
              >
                <span
                  className={`absolute left-1/2 w-4/5 max-w-6 -translate-x-1/2 bg-chart group-hover:brightness-75 group-focus:brightness-75 ${value < 0 ? "rounded-b" : "rounded-t"}`}
                  style={{
                    bottom: `${percent(Math.min(value, 0) - low)}%`,
                    height: `${percent(Math.abs(value))}%`,
                  }}
                />
                {(last - index) % every === 0 && (
                  <span
                    // Di layar sempit cuma selang-seling, supaya tanggalnya tidak bertabrakan.
                    className={`absolute top-full left-1/2 -translate-x-1/2 pt-2 text-muted text-xs tabular-nums ${((last - index) / every) % 2 ? "hidden sm:block" : ""}`}
                  >
                    {shortDay(day)}
                  </span>
                )}
              </Link>
            ))}
          </div>
          {shown && (
            <div
              aria-hidden
              className="pointer-events-none absolute bottom-full mb-1 whitespace-nowrap rounded-xl border border-line bg-surface px-3 py-1.5 text-sm shadow-sm"
              // Digeser sebanding posisinya, jadi tidak pernah keluar dari grafik.
              style={{
                left: `${((activeIndex + 0.5) / data.length) * 100}%`,
                transform: `translateX(-${((activeIndex + 0.5) / data.length) * 100}%)`,
              }}
            >
              <strong>{format(shown.value)}</strong> <span className="text-muted">{dayText(shown.day)}</span>
            </div>
          )}
        </div>
      </div>
    </figure>
  );
}
