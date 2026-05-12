import path from "node:path";
import os from "node:os";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Keep Vite's dep cache outside node_modules. OneDrive (and some AV tools) lock
// paths under node_modules and cause EPERM when Vite tries to replace .vite/deps.
const cacheDir = path.join(os.tmpdir(), "expense-tracker-vite-cache");

export default defineConfig({
  cacheDir,
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
  },
});
