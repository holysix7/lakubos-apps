import { index, layout, prefix, type RouteConfig, route } from "@react-router/dev/routes";

/** Cuma buat yang belum login. Yang sudah login dialihkan ke /dashboard. */
const publicRoutes = layout("routes/public/layout.tsx", [
  route("login", "routes/public/login.tsx"),
  route("register", "routes/public/register.tsx"),
]);

/** Wajib login. Route baru di sini otomatis ikut dijaga, termasuk yang tanpa tampilan. */
const protectedRoutes = layout("routes/protected/layout.tsx", [
  route("dashboard", "routes/protected/dashboard.tsx"),
  route("sales", "routes/protected/sales.tsx"),
  route("sales.csv", "routes/protected/sales-csv.ts"),
  route("products", "routes/protected/products.tsx"),
  // "new" = produk baru.
  route("products/:id", "routes/protected/product.tsx"),
  route("images/:id", "routes/protected/image.ts"),
  route("staff", "routes/protected/staff.tsx"),
  route("devices", "routes/protected/devices.tsx"),
  ...prefix("live", [
    route("dashboard", "routes/protected/live.dashboard.ts"),
    route("sales", "routes/protected/live.sales.ts"),
  ]),
]);

/** Dipanggil HP kasir dan RevenueCat, bukan browser. Tiap route mengecek aksesnya sendiri. */
const apiRoutes = [
  ...prefix("api", [
    route("login", "routes/api/login.ts"),
    route("logout", "routes/api/logout.ts"),
    route("store", "routes/api/store.ts"),
    route("catalog", "routes/api/catalog.ts"),
    route("pin/verify", "routes/api/pin-verify.ts"),
    route("pin/change", "routes/api/pin-change.ts"),
    route("sync", "routes/api/sync.ts"),
    route("products/:id/image", "routes/api/product-image.ts"),
    route("images/:id", "routes/api/image.ts"),
  ]),
  route("webhooks/revenuecat", "routes/api/revenuecat-webhook.ts"),
];

export default [
  index("routes/home.ts"),
  route("logout", "routes/logout.ts"),
  publicRoutes,
  protectedRoutes,
  ...apiRoutes,
] satisfies RouteConfig;
