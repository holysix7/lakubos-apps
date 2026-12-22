import { Outlet } from "react-router";
import { ProtectedTemplate } from "~/components/templates/protected-template";
import { authMiddleware, storeContext } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { getEntitlement } from "~/lib/subscription.server";
import type { Route } from "./+types/layout";

export const middleware: Route.MiddlewareFunction[] = [authMiddleware];

export function loader({ context }: Route.LoaderArgs) {
  const store = context.get(storeContext);
  return { storeName: store.name, plan: getEntitlement(getDb(), store.id).plan };
}

export default function ProtectedLayout({ loaderData }: Route.ComponentProps) {
  return (
    <ProtectedTemplate {...loaderData}>
      <Outlet />
    </ProtectedTemplate>
  );
}
