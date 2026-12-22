import { keepPreviousData, QueryCache, QueryClient } from "@tanstack/react-query";
import { showError } from "./show-error";

/** Sumber datanya SQLite di HP, jadi query dan mutation tidak boleh menunggu internet. */
export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: showError }),
  defaultOptions: {
    queries: { networkMode: "always", retry: false, placeholderData: keepPreviousData },
    mutations: { networkMode: "always", retry: false },
  },
});
