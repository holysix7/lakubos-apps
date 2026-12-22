import type { ReactNode } from "react";

export function PageTitle({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <div>
      <h1 className="font-bold text-2xl">{children}</h1>
      {note && <p className="text-muted">{note}</p>}
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-3 font-bold text-lg">{children}</h2>;
}
