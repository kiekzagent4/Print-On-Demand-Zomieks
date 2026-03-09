// @ts-nocheck — node types unavailable in web tsconfig
import { fileURLToPath } from "node:url";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@zomieks/design-tool": path.resolve(__dirname, "../../packages/design-tool/src")
    }
  },
  server: {
    host: true, // listen on 0.0.0.0 so port-forwarding works in Codespaces
    allowedHosts: true, // allow Cloudflare/ngrok/Codespace tunnel hostnames
    proxy: {
      // Fallback proxy — if API_BASE auto-detection fails, same-origin /api/* still works
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, ""),
      },
    },
  },
  /* P3: Split heavy vendor libraries into separate cached chunks */
  build: {
    sourcemap: false, // Reduce deploy size for production
    cssCodeSplit: true, // Only load CSS needed per route
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          "vendor-charts": ["recharts"],
          "vendor-motion": ["framer-motion"],
        }
      }
    }
  }
});
