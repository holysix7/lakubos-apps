export const PAGE_SIZE = 20;

/** Halaman dan urutan sebuah daftar, dibaca dari URL. */
export interface ListParams {
  page: number;
  /** null = urutan bawaan daftar itu. */
  sort: string | null;
  desc: boolean;
}

export interface PageInfo {
  page: number;
  pages: number;
  total: number;
}

/** Nilai yang tidak dikenal diabaikan, karena URL bisa diketik siapa saja. */
export function parseListParams(search: URLSearchParams, sortable: ReadonlyArray<string>): ListParams {
  const page = Number(search.get("page"));
  const sort = search.get("sort");
  return {
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    sort: sort && sortable.includes(sort) ? sort : null,
    desc: search.get("dir") === "desc",
  };
}

/** Halaman yang kelewatan dikembalikan ke halaman terakhir. */
export function pageInfo(page: number, total: number): PageInfo {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return { page: Math.min(page, pages), pages, total };
}
