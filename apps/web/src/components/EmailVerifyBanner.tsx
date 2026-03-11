import { useState } from "react";
import { useAuth, getAuthHeaders } from "../context/AuthContext";
import { API_BASE } from "../lib/api";

export function EmailVerifyBanner() {
  const { user } = useAuth();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  if (!user || user.role === "admin" || (user as { isEmailVerified?: boolean }).isEmailVerified) return null;

  const resend = async () => {
    setSending(true);
    try {
      await fetch(`${API_BASE}/auth/resend-verification`, {
        method: "POST",
        headers: getAuthHeaders(user),
      });
      setSent(true);
    } catch { /* ignore */ }
    finally { setSending(false); }
  };

  return (
    <div style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      padding: "10px 20px",
      background: "rgba(59, 130, 246, 0.08)",
      borderBottom: "1px solid rgba(59, 130, 246, 0.2)",
      color: "#2563eb",
      fontSize: 14,
      fontWeight: 500,
    }}>
      <span>Please verify your email address to access all features.</span>
      {sent ? (
        <span style={{ fontSize: 13, opacity: 0.8 }}>Verification email sent!</span>
      ) : (
        <button
          type="button"
          onClick={resend}
          disabled={sending}
          style={{
            padding: "6px 16px",
            borderRadius: 6,
            background: "#2563eb",
            color: "#fff",
            fontSize: 13,
            fontWeight: 600,
            border: "none",
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          {sending ? "Sending..." : "Resend Verification"}
        </button>
      )}
    </div>
  );
}
