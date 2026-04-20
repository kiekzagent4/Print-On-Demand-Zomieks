import { useCallback, useEffect, useRef, useState } from "react";

// Cloudflare Turnstile site key (public — pairs with TURNSTILE_SECRET_KEY on the API).
// Provide via apps/web/.env.local or build-time env: VITE_TURNSTILE_SITE_KEY=0x...
// When missing the hook falls through to a "dev-bypass" token so local and
// contributor builds work without provisioning Turnstile; production deploys
// should always set it.
const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || "";
const IS_DEV = import.meta.env.DEV || !SITE_KEY;

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: string | HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
          theme?: "light" | "dark" | "auto";
          size?: "normal" | "compact";
        },
      ) => string;
      remove: (widgetId: string) => void;
      reset: (widgetId: string) => void;
    };
  }
}

export function useTurnstile() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [token, setToken] = useState<string | null>(IS_DEV ? "dev-bypass" : null);

  const render = useCallback(() => {
    if (IS_DEV) return;
    if (!containerRef.current || !window.turnstile) return;
    // Remove previous widget if any
    if (widgetIdRef.current !== null) {
      try { window.turnstile.remove(widgetIdRef.current); } catch { /* noop */ }
    }
    setToken(null);
    widgetIdRef.current = window.turnstile.render(containerRef.current, {
      sitekey: SITE_KEY,
      callback: (t: string) => setToken(t),
      "expired-callback": () => setToken(null),
      "error-callback": () => setToken(null),
      theme: "light",
      size: "normal",
    });
  }, []);

  const reset = useCallback(() => {
    if (IS_DEV) { setToken("dev-bypass"); return; }
    setToken(null);
    if (widgetIdRef.current !== null && window.turnstile) {
      try { window.turnstile.reset(widgetIdRef.current); } catch { /* noop */ }
    }
  }, []);

  // Auto-render when the script is ready (skip in dev)
  useEffect(() => {
    if (IS_DEV) return;
    if (window.turnstile) {
      render();
      return;
    }
    // Poll for turnstile to load (script is async)
    let attempts = 0;
    const maxAttempts = 50; // 10 seconds max wait
    const interval = setInterval(() => {
      attempts++;
      if (window.turnstile) {
        clearInterval(interval);
        render();
      } else if (attempts >= maxAttempts) {
        // Turnstile script failed to load — bypass to avoid blocking the user
        clearInterval(interval);
        console.warn("[Turnstile] Script failed to load after 10s — bypassing verification");
        setToken("turnstile-timeout");
      }
    }, 200);
    return () => {
      clearInterval(interval);
      if (widgetIdRef.current !== null && window.turnstile) {
        try { window.turnstile.remove(widgetIdRef.current); } catch { /* noop */ }
      }
    };
  }, [render]);

  return { containerRef, token, reset };
}
