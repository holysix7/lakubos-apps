import type { Plan } from "@lakubos/core";
import type { ReactNode } from "react";
import { SiteHeader } from "../organisms/site-header";

export function ProtectedTemplate({
  storeName,
  plan,
  children,
}: {
  storeName: string;
  plan: Plan;
  children: ReactNode;
}) {
  return (
    <>
      <SiteHeader storeName={storeName} plan={plan} />
      <main className="mx-auto max-w-5xl p-4 pt-8">{children}</main>
    </>
  );
}
