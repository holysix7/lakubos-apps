import { useQuery } from "@tanstack/react-query";
import type { Ctx } from "../data/context";
import { useApp } from "../providers/app-provider";

/** Baca data dari SQLite. Otomatis dimuat ulang setelah useAppMutation berhasil. */
export function useLocalQuery<T>(key: ReadonlyArray<unknown>, load: (ctx: Ctx) => Promise<T>) {
  const { ctx } = useApp();
  return useQuery({ queryKey: key, queryFn: () => load(ctx) });
}
