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
};

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string, turnstileToken?: string) => Promise<void>;
  register: (name: string, email: string, password: string, storeSlug: string, turnstileToken?: string) => Promise<void>;
  adminLogin: (email: string, passphrase: string) => Promise<void>;
  logout: () => void;
  markEmailVerified: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_KEY = "zomieks_auth";
const TOKEN_KEY = "zomieks_token";
const REFRESH_TOKEN_KEY = "zomieks_refresh_token";
const ADMIN_TOKEN_KEY = "zomieks_admin_token";
const ADMIN_STORAGE_KEY = "zomieks_admin_auth";

function loadStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

function storeUser(user: AuthUser | null) {
  if (user) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}

function storeToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

function storeRefreshToken(refreshToken: string | null) {
  if (refreshToken) {
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  } else {
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Hydrate from localStorage on mount, validate session, and auto-refresh JWT
  useEffect(() => {
    const stored = loadStoredUser();
    if (stored) {
      setUser(stored);
      const token = getToken();
      if (token) {
        // Try to refresh the token immediately on mount (handles expired tokens)
        refreshAccessToken()
          .then((newToken) => {
            if (!newToken) {
              // Refresh failed — validate session to check if we should log out
              return fetch(`${API_BASE}/auth/session`, {
                headers: { Authorization: `Bearer ${token}` },
              }).then((res) => {
                if (!res.ok) {
                  console.warn("Session invalid. Logging out.");
                  setUser(null);
                  storeUser(null);
                  storeToken(null);
                  storeRefreshToken(null);
                }
              });
            }
            // Token refreshed successfully
          })
          .catch(() => {
            // Network error — keep the stored session for now
          })
          .finally(() => setLoading(false));
        return;
      }
    }
    setLoading(false);
  }, []);

  // Auto-refresh JWT every 45 minutes (JWT expires after 1 hour)
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(async () => {
      const newToken = await refreshAccessToken();
      if (!newToken) {
        console.warn("Auto-refresh failed. Session may have expired.");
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
      });
    } catch {
      throw new Error("Unable to reach the server. Please check your connection and try again.");
    }
    let data: { user?: AuthUser; token?: string; refreshToken?: string; error?: string };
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
    storeUser(data.user);
    storeToken(data.token || null);
    storeRefreshToken(data.refreshToken || null);
  }, []);

  const register = useCallback(
    async (name: string, email: string, password: string, storeSlug: string, turnstileToken?: string) => {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, storeSlug, turnstileToken }),
      });
      let data: { user?: AuthUser; token?: string; refreshToken?: string; error?: string };
      try {
        data = await res.json();
      } catch {
        throw new Error("An internal error occurred. Please try again later.");
      }
      if (!res.ok || !data.user) {
        throw new Error(data.error || "Registration failed");
      }
      setUser(data.user);
      storeUser(data.user);
      storeToken(data.token || null);
      storeRefreshToken(data.refreshToken || null);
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
      });
    } catch {
      throw new Error("Unable to reach the server. Please check your connection and try again.");
    }
    let data: { user?: AuthUser; token?: string; refreshToken?: string; error?: string };
    try {
      data = await res.json();
    } catch {
      // Response was not JSON (e.g. bot-protection plain text or Cloudflare error page)
      const status = res.status;
      if (status === 403) throw new Error("Request blocked. Please refresh the page and try again.");
      if (status >= 500) throw new Error("Server error. Please try again later.");
      throw new Error("An unexpected error occurred. Please try again later.");
    }
    if (!res.ok || !data.user) {
      throw new Error(data.error || "Admin login failed");
    }
    // Store admin token separately so seller pages can still access the seller token.
    if (data.token) localStorage.setItem(ADMIN_TOKEN_KEY, data.token);
    if (data.user) localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(data.user));
    // Also set the main token so admin pages work (they use getToken())
    setUser(data.user);
    storeUser(data.user);
    storeToken(data.token || null);
    storeRefreshToken(data.refreshToken || null);
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    storeUser(null);
    storeToken(null);
    storeRefreshToken(null);
  }, []);

  const markEmailVerified = useCallback(() => {
    setUser(prev => {
      if (!prev) return prev;
      const updated = { ...prev, isEmailVerified: true };
      storeUser(updated);
      return updated;
    });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, login, register, adminLogin, logout, markEmailVerified }),
    [user, loading, login, register, adminLogin, logout, markEmailVerified],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}

/**
 * Helper: returns headers to authenticate API requests for the current user.
 * Uses JWT Bearer token if available, falls back to legacy headers.
 */
export function getAuthHeaders(_user?: AuthUser | null): Record<string, string> {
  const token = getToken();
  if (token) {
    return { Authorization: `Bearer ${token}` };
  }
  return {};
}

/**
 * Try to refresh the access token using the stored refresh token.
 * Returns the new access token on success, or null on failure.
 */
export async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
  if (!refreshToken) return null;
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { token?: string };
    if (data.token) {
      localStorage.setItem(TOKEN_KEY, data.token);
      return data.token;
    }
    return null;
  } catch {
    return null;
  }
}
