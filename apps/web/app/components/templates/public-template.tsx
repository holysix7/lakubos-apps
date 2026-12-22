import type { ReactNode } from "react";

export function PublicTemplate({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-1 p-6">
      <p className="font-extrabold text-2xl">Lakubos</p>
      <div className="grid gap-6">{children}</div>
    </main>
  );
}
