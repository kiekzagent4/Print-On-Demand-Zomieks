import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import type { AuthUser } from "../context/AuthContext";

// Provide via apps/web/.env.local (dev) or build-time env (prod):
//   VITE_GOOGLE_CLIENT_ID=<project>.apps.googleusercontent.com
// When missing, the component renders nothing — public clones build cleanly
// without provisioning a Google OAuth project on day one.
const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || "";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: Record<string, unknown>) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
          prompt: () => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  text?: "signin_with" | "signup_with" | "continue_with";
  onError?: (msg: string) => void;
}

// Extracted so it can receive navigate function from the component
async function handleGoogleCredential(
  credential: string,
  setUserDirectly: (user: AuthUser) => void,
  setStatus: (msg: string) => void,
  navigateFn: (path: string) => void,
  onError?: (msg: string) => void,
) {
  setStatus("Verifying with Google...");
  try {
    const res = await fetch(`${API_BASE}/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential }),
      credentials: "include",
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Sign-in failed" }));
      setStatus("");
      onError?.((data as { error?: string }).error || "Google sign-in failed.");
      return;
    }

    const data = await res.json() as { user?: AuthUser };
    if (!data.user) {
      setStatus("");
      onError?.("No user data returned.");
      return;
    }

    setStatus("Signed in! Redirecting...");
    // Set user in React state — no page reload needed, cookies are already set
    setUserDirectly(data.user);
    // Use React Router navigate — avoids page reload which can lose cookies
    setTimeout(() => navigateFn("/dashboard"), 100);
  } catch {
    setStatus("");
    onError?.("Network error. Please try again.");
  }
}

export function GoogleSignInButton({ text = "continue_with", onError }: GoogleSignInButtonProps) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const initializedRef = useRef(false);
  const [status, setStatus] = useState("");
  const navigate = useNavigate();
  const { setUserDirectly } = useAuth();
  // Store refs to avoid stale closures in Google's callback
  const stateRef = useRef({ setUserDirectly, onError, navigate });
  stateRef.current = { setUserDirectly, onError, navigate };

  useEffect(() => {
    if (initializedRef.current) return;

    function onCredential(response: { credential?: string }) {
      if (!response.credential) return;
      handleGoogleCredential(
        response.credential,
        stateRef.current.setUserDirectly,
        setStatus,
        stateRef.current.navigate,
        stateRef.current.onError,
      );
    }

    function tryInit() {
      if (initializedRef.current || !window.google?.accounts?.id || !buttonRef.current) return;
      if (!GOOGLE_CLIENT_ID) return; // Hidden when the client ID isn't configured.
      initializedRef.current = true;

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: onCredential,
        // Use FedCM when available (Chrome 117+), fallback to popup
        use_fedcm_for_prompt: true,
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

    if (window.google?.accounts?.id) {
      tryInit();
      return;
    }

    if (!document.querySelector('script[src*="accounts.google.com/gsi/client"]')) {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.defer = true;
      s.onload = () => setTimeout(tryInit, 300);
      document.head.appendChild(s);
    } else {
      const iv = setInterval(() => {
        if (window.google?.accounts?.id) { clearInterval(iv); tryInit(); }
      }, 200);
      return () => clearInterval(iv);
    }
  }, [text]);

  if (status) {
    return (
      <div style={{ textAlign: "center", padding: "14px", color: "#7b2cbf", fontSize: "0.9rem", fontWeight: 600 }}>
        {status}
      </div>
    );
  }

  return <div ref={buttonRef} style={{ display: "flex", justifyContent: "center" }} />;
}
