import { useEffect, useRef, useState } from "react";
import { API_BASE } from "../lib/api";

const GOOGLE_CLIENT_ID = "YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: Record<string, unknown>) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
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
  // Use a ref for the callback so GSI always calls the latest version
  const callbackRef = useRef<(response: { credential: string }) => void>();

  callbackRef.current = async (response: { credential: string }) => {
    console.log("[Google Auth] Credential received");
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: response.credential }),
        credentials: "include",
      });
      const data = await res.json() as { user?: Record<string, unknown>; error?: string };
      if (!res.ok || !data.user) {
        console.error("[Google Auth] API error:", data.error);
        setLoading(false);
        onError?.(data.error || "Google sign-in failed.");
        return;
      }
      console.log("[Google Auth] Success — redirecting");
      window.location.href = "/dashboard";
    } catch (err) {
      console.error("[Google Auth] Fetch error:", err);
      setLoading(false);
      onError?.("Network error during Google sign-in.");
    }
  };

  useEffect(() => {
    if (initializedRef.current) return;

    function tryInit() {
      if (initializedRef.current || !window.google?.accounts?.id || !buttonRef.current) return;
      initializedRef.current = true;

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (resp: { credential: string }) => callbackRef.current?.(resp),
        ux_mode: "popup",
        context: text === "signup_with" ? "signup" : "signin",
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

    // Already loaded
    if (window.google?.accounts?.id) {
      tryInit();
      return;
    }

    // Load script
    if (!document.querySelector('script[src*="accounts.google.com/gsi/client"]')) {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.defer = true;
      s.onload = () => setTimeout(tryInit, 200);
      document.head.appendChild(s);
    } else {
      // Script exists but not ready yet
      const iv = setInterval(() => {
        if (window.google?.accounts?.id) { clearInterval(iv); tryInit(); }
      }, 150);
      return () => clearInterval(iv);
    }
  }, [text]);

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "14px", color: "#64748b", fontSize: "0.9rem" }}>
        Signing in with Google...
      </div>
    );
  }

  return <div ref={buttonRef} style={{ display: "flex", justifyContent: "center" }} />;
}
