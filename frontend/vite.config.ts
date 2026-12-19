import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "landar-offline-shell",
      apply: "build",
      enforce: "post",
      generateBundle(_, bundle) {
        const files = [
          ...Object.keys(bundle),
          "manifest.webmanifest",
          "icon-192.png",
          "icon-512.png",
          "apple-touch-icon.png",
        ];
        this.emitFile({
          type: "asset",
          fileName: "sw.js",
          source: `const cacheName = "landar-shell-${Date.now()}";
const shell = ${JSON.stringify(files.map((file) => "/" + file))};
${readFileSync("service-worker.js", "utf8")}`,
        });
      },
    },
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          mantine: [
            "@mantine/core",
            "@mantine/hooks",
            "@mantine/notifications",
          ],
          queries: ["@tanstack/react-query"],
        },
      },
    },
  },
  server: {
    proxy: { "/api": { target: "http://127.0.0.1:8000", changeOrigin: false } },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});
