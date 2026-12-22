import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Ctx, Page } from "../data/context";
import { useApp } from "../providers/app-provider";

const PAGE_SIZE = 20;

/** Seperti useLocalQuery, tapi untuk daftar panjang: baris berikutnya baru dibaca saat digulir. */
export function useLocalPages<Row>(
  key: ReadonlyArray<unknown>,
  load: (ctx: Ctx, page: Page) => Promise<Array<Row>>,
) {
  const { ctx } = useApp();
  const query = useInfiniteQuery({
    queryKey: [...key, "pages"],
    queryFn: ({ pageParam }) => load(ctx, { limit: PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length < PAGE_SIZE ? undefined : pages.length * PAGE_SIZE),
  });
  // onEndReached cuma dipanggil sekali. Kalau saat itu daftar sedang disegarkan, permintaannya diingat dulu.
  const [waiting, setWaiting] = useState(false);
  const { hasNextPage, isFetching, fetchNextPage } = query;
  useEffect(() => {
    if (!waiting || isFetching) return;
    setWaiting(false);
    if (hasNextPage) void fetchNextPage();
  }, [waiting, isFetching, hasNextPage, fetchNextPage]);
  return {
    /** undefined = belum selesai dibaca. */
    rows: query.data?.pages.flat(),
    /** Pasang di onEndReached. */
    loadMore: () => {
      if (hasNextPage) setWaiting(true);
    },
  };
}
