import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    tailwind(),
    {
      name: "powerlens:lucide-webview",
      apply: "build",
      // The desktop WebView is entirely client-side. Remove Lucide's React
      // Server Components boundary before bundling, preserving source lines.
      transform: {
        filter: {
          id: /\/lucide-react\/dist\/esm\/(Icon|context)\.mjs$/,
        },
        handler(code) {
          return code.replace(/^("use strict";\r?\n)"use client";/, "$1");
        },
      },
    },
  ],
});
