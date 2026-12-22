import { existsSync } from "node:fs";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  plugins: [tailwindcss(), reactRouter()],
  resolve: { tsconfigPaths: true },
  // Supaya HP di WiFi yang sama bisa mengakses server development.
  server: { host: true, port: 5173, strictPort: true },
});
