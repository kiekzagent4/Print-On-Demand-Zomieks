import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import type { IncomingMessage, ServerResponse } from "node:http";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * claudeInspectorPlugin — dev-only Vite middleware.
 *
 * Receives POST /__claude__/select from the ClaudeSelector overlay and writes
 * the selection payload to <repo-root>/.claude-selection.json so Claude can
 * read exactly which component / element the user clicked in the live preview.
 */
function claudeInspectorPlugin(): Plugin {
  const selectionFile = path.resolve(__dirname, "../../.claude-selection.json");
  return {
    name: "claude-inspector",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__claude__/select", (req: IncomingMessage, res: ServerResponse) => {
        if (req.method !== "POST") {
          res.writeHead(405);
          res.end();
          return;
        }
        let body = "";
        req.on("data", (chunk: string) => (body += chunk));
        req.on("end", () => {
          try {
            const data = JSON.parse(body);
            fs.writeFileSync(selectionFile, JSON.stringify(data, null, 2));
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end('{"ok":true}');
          } catch {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end('{"ok":false}');
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), claudeInspectorPlugin()],
  resolve: {
    alias: {
      "@zomieks/design-tool": path.resolve(__dirname, "../../packages/design-tool/src")
    }
  },
  server: {
    host: true, // listen on 0.0.0.0 so port-forwarding works in Codespaces
    allowedHosts: [
      "localhost",
      ".github.dev",
      ".gitpod.io",
      ".zomieks.com",
      ".pages.dev",
      ".workers.dev",
    ],
    headers: {
      // Allow Google Sign-In popup to communicate back via postMessage
      "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    },
    proxy: {
      // Fallback proxy — if API_BASE auto-detection fails, same-origin /api/* still works
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, ""),
        // Ensure cookies work through the proxy
        cookieDomainRewrite: { "*": "" },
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
          // Heavy export libs — only used on Finances (jspdf) / product tiles
          // with a thumbhash. Split them out so landing/auth/checkout don't
          // pay for them on first load.
          "vendor-pdf": ["jspdf"],
          "vendor-thumbhash": ["thumbhash"],
        }
      }
    }
  }
});
