import { useEffect, useRef, useCallback, useState } from "react";
import { API_BASE } from "../lib/api";

const GOOGLE_CLIENT_ID = "YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: string;
              size?: string;
              width?: number;
              text?: string;
              shape?: string;
              logo_alignment?: string;
            },
          ) => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  text?: "signin_with" | "signup_with" | "continue_with";
  onError?: (msg: string) => void;
}

export function GoogleSignInButton({ text = "continue_with", onError }: GoogleSignInButtonProps) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const initializedRef = useRef(false);
  const [loading, setLoading] = useState(false);

  const handleCredentialResponse = useCallback(async (response: { credential: string }) => {
    console.log("[Google Auth] Credential received, calling API...");
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: response.credential }),
        credentials: "include",
      });
      const data = await res.json() as {
        user?: { id: string; email: string; role: string; name: string; storeSlug?: string };
        error?: string;
      };
      if (!res.ok || !data.user) {
        console.error("[Google Auth] API error:", data.error);
        setLoading(false);
        onError?.(data.error || "Google sign-in failed. Please try again.");
        return;
      }
      console.log("[Google Auth] Success, redirecting to dashboard...");
      // Full page reload to pick up cookie session
      window.location.href = "/dashboard";
    } catch (err) {
      console.error("[Google Auth] Network error:", err);
      setLoading(false);
      onError?.("Network error during Google sign-in. Please try again.");
    }
  }, [onError]);

  useEffect(() => {
    function tryInitialize() {
      if (initializedRef.current) return;
      if (!window.google?.accounts?.id || !buttonRef.current) return;

      initializedRef.current = true;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleCredentialResponse,
      });
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: "outline",
        size: "large",
        width: 360,
        text,
        shape: "pill",
        logo_alignment: "left",
      });
    }

    // If GSI is already loaded
    if (window.google?.accounts?.id) {
      tryInitialize();
      return;
    }

    // Load GSI script if not present
    if (!document.querySelector('script[src*="accounts.google.com/gsi/client"]')) {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = () => {
        // Small delay to ensure google object is fully initialized
        setTimeout(tryInitialize, 100);
      };
      document.head.appendChild(script);
    } else {
      // Script tag exists but hasn't loaded yet — poll for it
      const interval = setInterval(() => {
        if (window.google?.accounts?.id) {
          clearInterval(interval);
          tryInitialize();
        }
      }, 100);
      return () => clearInterval(interval);
    }
  }, [handleCredentialResponse, text]);

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "12px", color: "#64748b", fontSize: "0.9rem" }}>
        Signing in with Google...
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
      <div ref={buttonRef} />
      {/* Fallback if Google button doesn't render */}
      {!initializedRef.current && (
        <noscript>
          <p style={{ color: "#94a3b8", fontSize: "0.8rem" }}>Google Sign-In requires JavaScript</p>
        </noscript>
      )}
    </div>
  );
}
