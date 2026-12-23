import { Form, Link } from "react-router";
import { type DayRange, MAX_RANGE_DAYS, RANGE_PRESETS } from "~/lib/day-range";
import { Button, buttonClass } from "../atoms/button";
import { Input } from "../atoms/input";

export function RangeFilter({ range, today }: { range: DayRange; today: string }) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex gap-2">
          {RANGE_PRESETS.map((days) => (
            <Link
              key={days}
              to={`?range=${days}`}
              preventScrollReset
              aria-current={range.preset === days ? "true" : undefined}
              className={buttonClass(range.preset === days ? "primary" : "quiet")}
            >
              {days} hari
            </Link>
          ))}
        </div>
        <Form key={range.query} className="flex flex-wrap items-center gap-2" preventScrollReset>
          <div className="w-40">
            <Input
              type="date"
              name="from"
              required
              max={today}
              defaultValue={range.from}
              aria-label="Dari tanggal"
            />
          </div>
          <span className="text-muted">sampai</span>
          <div className="w-40">
            <Input
              type="date"
              name="to"
              required
              max={today}
              defaultValue={range.to}
              aria-label="Sampai tanggal"
            />
          </div>
          <Button kind="quiet">Lihat</Button>
        </Form>
      </div>
      {range.clipped && (
        <p className="text-muted">Maksimal {MAX_RANGE_DAYS} hari, jadi tanggal awalnya dimajukan.</p>
      )}
    </div>
  );
}
