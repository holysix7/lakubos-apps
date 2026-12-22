import type { ReactNode } from "react";

export function Panel({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto rounded-2xl border border-line bg-surface">{children}</div>;
}
