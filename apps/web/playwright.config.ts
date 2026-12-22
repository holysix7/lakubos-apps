import { defineConfig } from "@playwright/test";

const PORT = 5199;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "pnpm db:migrate && pnpm build && pnpm start",
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    env: {
      NODE_ENV: "production",
      PORT: String(PORT),
      DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgres://localhost:5432/lakubos_e2e",
      SESSION_SECRET: "playwright",
      INSECURE_COOKIES: "true",
      REVENUECAT_WEBHOOK_SECRET: "playwright",
    },
  },
});
