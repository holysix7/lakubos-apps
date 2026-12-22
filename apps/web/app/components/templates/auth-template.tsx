import type { ReactNode } from "react";

export function AuthTemplate({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <div>
        <p className="font-extrabold text-2xl">Lakubos</p>
        <h1 className="mt-1 text-muted">{title}</h1>
      </div>
      {children}
    </main>
  );
}
