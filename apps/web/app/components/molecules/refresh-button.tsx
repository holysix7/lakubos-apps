import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { useRevalidator } from "react-router";
import { Icon } from "../atoms/icon";

/** Ambil ulang data halaman ini: yang dari loader dan yang dipegang React Query. */
export function RefreshButton() {
  const { revalidate, state } = useRevalidator();
  const queryClient = useQueryClient();
  const busy = useIsFetching() > 0 || state !== "idle";
  return (
    <button
      type="button"
      aria-busy={busy}
      onClick={() => {
        void revalidate();
        void queryClient.invalidateQueries();
      }}
      className="inline-flex cursor-pointer items-center gap-2 py-2 text-muted hover:text-ink"
    >
      <span className={busy ? "animate-spin motion-reduce:animate-none" : ""}>
        <Icon name="sync" size={18} />
      </span>
      Muat ulang
    </button>
  );
}
