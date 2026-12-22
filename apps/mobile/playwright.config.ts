import { defineConfig } from "@playwright/test";

/**
 * Playwright tidak bisa mengendalikan app Android, jadi yang dites adalah app yang sama versi browser.
 * Kamera, suara, printer, dan pembelian Pro tetap harus dites di HP.
 */
export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: {
    baseURL: "http://localhost:3777",
    viewport: { width: 390, height: 844 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: { command: "node e2e/serve.mjs", url: "http://localhost:3777", reuseExistingServer: false },
});
