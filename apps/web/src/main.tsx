import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import "./styles/base.css";
import "./styles/forms.css";
import "./styles/buttons.css";
import "./styles/layout.css";
import "./styles/components.css";
import "./styles/pages.css";
import "./styles/website-builder.css";
import "./styles/animations.css";
// PWA removed — keeping as standard website
import { ClaudeSelector } from "./dev/ClaudeSelector";
import { ErrorBoundary } from "./components/ErrorBoundary";

/**
 * Clear any service workers and caches left behind by the removed PWA.
 * Runs BEFORE React render so a stale SW can't intercept the initial chunk
 * fetches and serve outdated JS (which caused blank/white screens on mobile
 * for visitors who had installed the old PWA). New visitors pay zero cost —
 * both promises resolve immediately when there's nothing to clear.
 */
async function clearLegacyPwa(): Promise<void> {
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
    }
  } catch { /* ignore */ }
  try {
    if ("caches" in globalThis) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
    }
  } catch { /* ignore */ }
}

function mount(): void {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
        {import.meta.env.DEV && <ClaudeSelector />}
      </ErrorBoundary>
    </React.StrictMode>
  );
}

// Render inside .finally so SW/cache issues never block app start.
clearLegacyPwa().finally(mount);
