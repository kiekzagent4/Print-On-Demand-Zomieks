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
  getHeaders: () => Record<string, string>;
};

const PartnerAuthContext = createContext<PartnerAuthContextValue | null>(null);

const PARTNER_TOKEN_KEY = "partner_token";
const PARTNER_NAME_KEY = "partner_name";
const PARTNER_ID_KEY = "partner_id";

export function PartnerAuthProvider({ children }: { children: ReactNode }) {
  const [partnerToken, setPartnerToken] = useState<string | null>(
    () => localStorage.getItem(PARTNER_TOKEN_KEY),
  );
  const [partnerData, setPartnerData] = useState<PartnerData | null>(null);
  const [loading, setLoading] = useState(true);

  // Validate token on mount by calling the partner profile endpoint
  useEffect(() => {
    const token = localStorage.getItem(PARTNER_TOKEN_KEY);
    if (!token) {
      setLoading(false);
      return;
    }

    fetch(`${API_BASE}/partner/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) {
          // Token is invalid — clear everything
          console.warn("[PartnerAuth] Token validation failed. Clearing session.");
          setPartnerToken(null);
          setPartnerData(null);
          localStorage.removeItem(PARTNER_TOKEN_KEY);
          localStorage.removeItem(PARTNER_NAME_KEY);
          localStorage.removeItem(PARTNER_ID_KEY);
          return;
        }
        return res.json();
      })
      .then((data) => {
        if (data?.partner) {
          setPartnerData({
            id: data.partner.id,
            name: data.partner.name,
            email: data.partner.email,
          });
        }
      })
      .catch(() => {
        // Network error — keep stored session for now
      })
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback((token: string, data: PartnerData) => {
    localStorage.setItem(PARTNER_TOKEN_KEY, token);
    localStorage.setItem(PARTNER_NAME_KEY, data.name);
    localStorage.setItem(PARTNER_ID_KEY, data.id);
    setPartnerToken(token);
    setPartnerData(data);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(PARTNER_TOKEN_KEY);
    localStorage.removeItem(PARTNER_NAME_KEY);
    localStorage.removeItem(PARTNER_ID_KEY);
    setPartnerToken(null);
    setPartnerData(null);
  }, []);

  const getHeaders = useCallback((): Record<string, string> => {
    if (partnerToken) {
      return { Authorization: `Bearer ${partnerToken}`, "Content-Type": "application/json" };
    }
    return { "Content-Type": "application/json" };
  }, [partnerToken]);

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
