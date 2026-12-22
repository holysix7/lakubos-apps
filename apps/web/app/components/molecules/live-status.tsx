import type { UseQueryResult } from "@tanstack/react-query";
import { localTime } from "~/lib/local-time";
import { Icon } from "../atoms/icon";

type Query = Pick<UseQueryResult, "dataUpdatedAt" | "failureCount" | "fetchStatus">;

export function LiveStatus({ query, offset }: { query: Query; offset: number }) {
  const updated = localTime(new Date(query.dataUpdatedAt).toISOString(), offset);
  const disconnected = query.failureCount > 0 || query.fetchStatus === "paused";
  return (
    <p
      role="status"
      className={`flex items-center gap-2 text-sm ${disconnected ? "text-danger" : "text-muted"}`}
    >
      <Icon name="sync" size={16} />
      {disconnected ? `Koneksi putus. Data terakhir ${updated}` : `Update otomatis, terakhir ${updated}`}
    </p>
  );
}
