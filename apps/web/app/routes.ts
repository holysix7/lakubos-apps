import { index, layout, type RouteConfig, route } from "@react-router/dev/routes";

export default [
  index("routes/home.ts"),
  route("login", "routes/login.tsx"),
  route("register", "routes/register.tsx"),
  route("logout", "routes/logout.ts"),
  layout("routes/dashboard-layout.tsx", [
    route("dashboard", "routes/dashboard.tsx"),
    route("sales", "routes/sales.tsx"),
    route("products", "routes/products.tsx"),
    route("devices", "routes/devices.tsx"),
  ]),
  route("live/dashboard", "routes/live.dashboard.ts"),
  route("live/sales", "routes/live.sales.ts"),
  route("sales.csv", "routes/sales-csv.ts"),
  route("api/pair", "routes/api.pair.ts"),
  route("api/sync", "routes/api.sync.ts"),
  route("api/entitlement", "routes/api.entitlement.ts"),
  route("webhooks/revenuecat", "routes/webhooks.revenuecat.ts"),
] satisfies RouteConfig;
