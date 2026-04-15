import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { API_BASE } from "../lib/api";

export type UserRole = "buyer" | "seller" | "admin";

export type AuthUser = {
  id: string;
  email: string;
  role: UserRole;
  name: string;
  storeSlug?: string;
  isEmailVerified?: boolean;
  isSandbox?: boolean;
  onboardingStep?: number;
  onboardingCompletedAt?: string | null;
};

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string, turnstileToken?: string) => Promise<void>;
  register: (name: string, email: string, password: string, storeSlug: string, turnstileToken?: string) => Promise<void>;
  adminLogin: (email: string, passphrase: string) => Promise<void>;
  logout: () => void;
  markEmailVerified: () => void;
  /** Set user state directly (used by Google Sign-In after API call sets cookies) */
  setUserDirectly: (user: AuthUser) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Auth is now cookie-based (HttpOnly). Tokens are managed by the API via
 * Set-Cookie headers. The frontend only stores non-secret user display info
 * in React state, hydrated from /auth/me on mount.
 */

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Hydrate user from cookie-authenticated /auth/me on mount (with timeout)
  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10_000);
    fetch(`${API_BASE}/auth/me`, { credentials: "include", signal: controller.signal })
      .then(async (res) => {
        if (res.ok) {
          const data = (await res.json()) as { user?: AuthUser | null };
          if (data.user) {
            setUser(data.user);
          }
        }
      })
      .catch(() => {
        // Network error or timeout — no session
      })
      .finally(() => {
        clearTimeout(timeoutId);
        setLoading(false);
      });
    return () => { clearTimeout(timeoutId); controller.abort(); };
  }, []);

  // Auto-refresh JWT every 45 minutes (JWT expires after 1 hour)
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
          credentials: "include",
        });
        if (!res.ok) {
          setUser(null);
        }
      } catch {
        // Network error — keep session for now
      }
    }, 45 * 60 * 1000);
    return () => clearInterval(interval);
  }, [user]);

  const login = useCallback(async (email: string, password: string, turnstileToken?: string) => {
    let res: Response;
    try {
      res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, turnstileToken }),
        credentials: "include",
      });
    } catch {
      throw new Error("Unable to reach the server. Please check your connection and try again.");
    }
    let data: { user?: AuthUser; error?: string };
    try {
      data = await res.json();
    } catch {
      const status = res.status;
      if (status === 403) throw new Error("Request blocked. Please refresh the page and try again.");
      if (status >= 500) throw new Error("Server error. Please try again later.");
      throw new Error("An unexpected error occurred. Please try again later.");
    }
    if (!res.ok || !data.user) {
      throw new Error(data.error || "Login failed");
    }
    setUser(data.user);
  }, []);

  const register = useCallback(
    async (name: string, email: string, password: string, storeSlug: string, turnstileToken?: string) => {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, storeSlug, turnstileToken }),
        credentials: "include",
      });
      let data: { user?: AuthUser; error?: string };
      try {
        data = await res.json();
      } catch {
        throw new Error("An internal error occurred. Please try again later.");
      }
      if (!res.ok || !data.user) {
        throw new Error(data.error || "Registration failed");
      }
      setUser(data.user);
    },
    [],
  );

  const adminLogin = useCallback(async (email: string, passphrase: string) => {
    let res: Response;
    try {
      res = await fetch(`${API_BASE}/admin/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, passphrase }),
        credentials: "include",
      });
    } catch {
      throw new Error("Unable to reach the server. Please check your connection and try again.");
    }
    let data: { user?: AuthUser; error?: string };
    try {
      data = await res.json();
    } catch {
      const status = res.status;
      if (status === 403) throw new Error("Request blocked. Please refresh the page and try again.");
      if (status >= 500) throw new Error("Server error. Please try again later.");
      throw new Error("An unexpected error occurred. Please try again later.");
    }
    if (!res.ok || !data.user) {
      throw new Error(data.error || "Admin login failed");
    }
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    // Clear client-side auth state FIRST for immediate UI response so a
    // stuck/slow logout request can't strand the seller on a dashboard that
    // still looks signed in.
    setUser(null);
    // Clear any legacy localStorage keys from previous versions
    try { localStorage.removeItem("zomieks_auth"); } catch { /* ignore */ }
    try { localStorage.removeItem("zomieks_token"); } catch { /* ignore */ }
    try { localStorage.removeItem("zomieks_refresh_token"); } catch { /* ignore */ }
    try { localStorage.removeItem("zomieks_admin_token"); } catch { /* ignore */ }
    try { localStorage.removeItem("zomieks_admin_auth"); } catch { /* ignore */ }
    // Clear session storage (pending checkout, etc.)
    try { sessionStorage.removeItem("zomieks_pending_checkout"); } catch { /* ignore */ }
    try { sessionStorage.removeItem("zomieks_chunk_retry"); } catch { /* ignore */ }

    // AWAIT the server cookie clear (bounded by a 3s abort) so the HttpOnly
    // session/refresh cookies are actually gone before the caller navigates.
    //
    // CRITICAL: we MUST send Content-Type: application/json + a JSON body.
    // The API has a content-type-validation middleware ahead of all routes
    // that 415s any non-GET request without application/json. Without these
    // headers the logout request was dying at the middleware and never
    // reaching clearAuthCookies — which is why users stayed logged in even
    // though the UI redirected to /login (the still-valid refresh cookie
    // would re-hydrate the user on the next session check).
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      try {
        await fetch(`${API_BASE}/auth/logout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
          credentials: "include",
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }
    } catch {
      // Hung/aborted/offline — local state is already cleared. The cookie
      // will expire naturally; in the worst case the user re-appears as
      // authenticated until the 7-day refresh cookie expires, but that's
      // better than blocking the UI forever.
    }
  }, []);

  const markEmailVerified = useCallback(() => {
    setUser(prev => {
      if (!prev) return prev;
      return { ...prev, isEmailVerified: true };
    });
  }, []);

  const setUserDirectly = useCallback((u: AuthUser) => {
    setUser(u);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, login, register, adminLogin, logout, markEmailVerified, setUserDirectly }),
    [user, loading, login, register, adminLogin, logout, markEmailVerified, setUserDirectly],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}

/**
 * Returns empty headers — auth is now cookie-based.
 * Kept for backward compatibility. Credentials are handled by the global fetch interceptor.
 */
export function getAuthHeaders(_user?: AuthUser | null): Record<string, string> {
  return {};
}

/**
 * @deprecated — Token is now in HttpOnly cookie. Use authFetch with credentials: "include".
 */
export function getToken(): string | null {
  return null;
}

/**
 * Try to refresh the access token using the HttpOnly refresh cookie.
 * Returns the new access token string on success (from response body), or null.
 */
export async function refreshAccessToken(): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
      credentials: "include",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { token?: string };
    return data.token || null;
  } catch {
    return null;
  }
}
