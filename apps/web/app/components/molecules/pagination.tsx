import { Link, useSearchParams } from "react-router";
import { PAGE_SIZE, type PageInfo } from "~/lib/list-params";
import { buttonClass } from "../atoms/button";

export function Pagination({ page, pages, total }: PageInfo) {
  const [search] = useSearchParams();
  if (pages <= 1) return null;
  const to = (target: number) => {
    const params = new URLSearchParams(search);
    params.set("page", String(target));
    return `?${params}`;
  };
  const first = (page - 1) * PAGE_SIZE + 1;
  return (
    <nav aria-label="Halaman" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-muted tabular-nums">
        {first}–{Math.min(page * PAGE_SIZE, total)} dari {total}
      </p>
      <div className="flex gap-2">
        {page > 1 && (
          <Link to={to(page - 1)} className={buttonClass("quiet")}>
            Sebelumnya
          </Link>
        )}
        {page < pages && (
          <Link to={to(page + 1)} className={buttonClass("quiet")}>
            Berikutnya
          </Link>
        )}
      </div>
    </nav>
  );
}
