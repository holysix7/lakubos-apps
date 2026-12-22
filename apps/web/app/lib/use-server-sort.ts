import type { OnChangeFn, SortingState } from "@tanstack/react-table";
import { useMemo } from "react";
import { useSearchParams } from "react-router";

/** Urutan tabel disimpan di URL dan dikerjakan server, karena browser cuma memegang satu halaman. */
export function useServerSort(): { sorting: SortingState; onSortingChange: OnChangeFn<SortingState> } {
  const [search, setSearch] = useSearchParams();
  const id = search.get("sort");
  const desc = search.get("dir") === "desc";
  const sorting = useMemo(() => (id ? [{ id, desc }] : []), [id, desc]);
  return {
    sorting,
    onSortingChange(update) {
      const [next] = typeof update === "function" ? update(sorting) : update;
      setSearch(
        (old) => {
          const params = new URLSearchParams(old);
          for (const key of ["sort", "dir", "page"]) params.delete(key);
          if (next) {
            params.set("sort", next.id);
            params.set("dir", next.desc ? "desc" : "asc");
          }
          return params;
        },
        { preventScrollReset: true },
      );
    },
  };
}
