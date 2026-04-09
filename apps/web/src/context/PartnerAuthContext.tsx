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

export type PartnerData = {
  id: string;
  name: string;
  email: string;
};

type PartnerAuthContextValue = {
  partnerToken: string | null;
  partnerData: PartnerData | null;
  loading: boolean;
  login: (token: string, data: PartnerData) => void;
  logout: () => void;
  /** @deprecated Auth is now cookie-based. Use credentials: "include" instead. */
  getHeaders: () => Record<string, string>;
};

const PartnerAuthContext = createContext<PartnerAuthContextValue | null>(null);

// Legacy keys — kept for migration cleanup only
const PARTNER_TOKEN_KEY = "partner_token";
const PARTNER_NAME_KEY = "partner_name";
const PARTNER_ID_KEY = "partner_id";

export function PartnerAuthProvider({ children }: { children: ReactNode }) {
  const [partnerToken, setPartnerToken] = useState<string | null>("cookie");
  const [partnerData, setPartnerData] = useState<PartnerData | null>(null);
  const [loading, setLoading] = useState(true);

  // Validate session on mount via cookie-authenticated endpoint
  useEffect(() => {
    // Clean up any legacy localStorage tokens (migration to cookies)
    localStorage.removeItem(PARTNER_TOKEN_KEY);
    localStorage.removeItem(PARTNER_NAME_KEY);
    localStorage.removeItem(PARTNER_ID_KEY);

    fetch(`${API_BASE}/partner/profile`, {
      credentials: "include",
    })
      .then((res) => {
        if (!res.ok) {
          setPartnerToken(null);
          setPartnerData(null);
          return;
        }
        return res.json();
      })
      .then((data) => {
        if (data?.partner) {
          setPartnerToken("cookie");
          setPartnerData({
            id: data.partner.id,
            name: data.partner.name,
            email: data.partner.email,
          });
        }
      })
      .catch(() => {
        // Network error — keep session for now
      })
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback((_token: string, data: PartnerData) => {
    // Token is now set as HttpOnly cookie by the API — just update local state
    setPartnerToken("cookie");
    setPartnerData(data);
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch(`${API_BASE}/partner/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // Best-effort — clear local state regardless
    }
    setPartnerToken(null);
    setPartnerData(null);
  }, []);

  /** @deprecated Auth is now cookie-based. Use credentials: "include" instead. */
  const getHeaders = useCallback((): Record<string, string> => {
    return { "Content-Type": "application/json" };
  }, []);

  const value = useMemo<PartnerAuthContextValue>(
    () => ({ partnerToken, partnerData, loading, login, logout, getHeaders }),
    [partnerToken, partnerData, loading, login, logout, getHeaders],
  );

  return (
    <PartnerAuthContext.Provider value={value}>
      {children}
    </PartnerAuthContext.Provider>
  );
}

export function usePartnerAuth(): PartnerAuthContextValue {
  const ctx = useContext(PartnerAuthContext);
  if (!ctx) throw new Error("usePartnerAuth must be used within <PartnerAuthProvider>");
  return ctx;
}
