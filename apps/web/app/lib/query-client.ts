import { type DehydratedState, dehydrate, QueryClient, type QueryKey } from "@tanstack/react-query";

export const createQueryClient = () =>
  // Data dari loader baru saja diambil, jadi jangan langsung diminta lagi saat halaman tampil.
  new QueryClient({ defaultOptions: { queries: { staleTime: 5_000 } } });

/** Bungkus data loader supaya jadi isi awal cache React Query di browser. */
export function dehydrateData(queryKey: QueryKey, data: unknown): DehydratedState {
  const client = createQueryClient();
  client.setQueryData(queryKey, data);
  return dehydrate(client);
}
