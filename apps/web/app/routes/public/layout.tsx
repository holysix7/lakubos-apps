import { Outlet } from "react-router";
import { PublicTemplate } from "~/components/templates/public-template";
import { guestMiddleware } from "~/lib/auth.server";
import type { Route } from "./+types/layout";

export const middleware: Array<Route.MiddlewareFunction> = [guestMiddleware];

export default function PublicLayout() {
  return (
    <PublicTemplate>
      <Outlet />
    </PublicTemplate>
  );
}
