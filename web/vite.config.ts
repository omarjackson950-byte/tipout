import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Pages sets VITE_BASE=/tipout/. A local `npm run dev` leaves it unset and stays at /.
const base = process.env.VITE_BASE || "/";

export default defineConfig({
  base,
  plugins: [react()],
  define: { global: "globalThis" },
  resolve: { alias: { buffer: "buffer" } },
  server: {
    host: "127.0.0.1",
    fs: { allow: [".."] },
  },
  preview: { host: "127.0.0.1" },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
