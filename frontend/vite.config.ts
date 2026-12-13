import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, searchForWorkspaceRoot } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      "@res": path.resolve(import.meta.dirname, "../res"),
    },
  },
  build: {
    rollupOptions: {
      input: {
        "main-dps": path.resolve(import.meta.dirname, "main-dps.html"),
        console: path.resolve(import.meta.dirname, "console.html"),
        hud: path.resolve(import.meta.dirname, "hud.html"),
        notification: path.resolve(import.meta.dirname, "notification.html"),
        "combat-details": path.resolve(
          import.meta.dirname,
          "combat-details.html",
        ),
        "abyss-values": path.resolve(import.meta.dirname, "abyss-values.html"),
      },
    },
  },
  server: {
    fs: {
      allow: [
        searchForWorkspaceRoot(process.cwd()),
        path.resolve(import.meta.dirname, "../res"),
      ],
    },
  },
});
