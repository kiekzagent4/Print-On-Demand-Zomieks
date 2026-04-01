import { useEffect, useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { API_BASE } from "../lib/api";

function updateStoredEmailVerified() {
  try {
    const raw = localStorage.getItem("zomieks_auth");
    if (raw) {
      const u = JSON.parse(raw);
      u.isEmailVerified = true;
      localStorage.setItem("zomieks_auth", JSON.stringify(u));
    }
  } catch { /* ignore */ }
}

/**
 * /verify-email?token=xxx
 * Calls the API verification endpoint and shows the result.
 */
export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token");
  const [status, setStatus] = useState<"loading" | "success" | "already" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setErrorMsg("Missing verification token.");
      return;
    }

    (async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/verify-email?token=${encodeURIComponent(token)}`);
        const data = (await res.json()) as { ok?: boolean; error?: string; emailVerified?: string };

        if (data.emailVerified === "success") {
          updateStoredEmailVerified();
          setStatus("success");
        } else if (data.emailVerified === "already") {
          updateStoredEmailVerified();
          setStatus("already");
        } else {
          setStatus("error");
          setErrorMsg(data.error || "Verification failed.");
        }
      } catch {
        setStatus("error");
        setErrorMsg("Network error. Please check your connection and try again.");
      }
    })();
  }, [token]);

  if (status === "loading") {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "60vh", flexDirection: "column", gap: 16 }}>
        <div style={{ width: 32, height: 32, border: "3px solid #e5e7eb", borderTopColor: "#7b2cbf", borderRadius: "50%", animation: "spin 0.6s linear infinite" }} />
        <p style={{ color: "#6b7280", fontSize: "0.9rem" }}>Verifying your email...</p>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f8fafc" }}>
        <div style={{ maxWidth: 440, width: "100%", textAlign: "center", background: "#fff", borderRadius: 20, padding: "48px 32px", border: "1px solid #e2e8f0", boxShadow: "0 4px 24px rgba(0,0,0,0.06)" }}>
          <div style={{ fontSize: "3rem", marginBottom: 16, color: "#16a34a" }}>&#10003;</div>
          <h2 style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: 8, color: "#065f46" }}>Email Verified!</h2>
          <p style={{ color: "#64748b", fontSize: "0.95rem", marginBottom: 24 }}>
            Your email has been successfully verified. You can now access all features.
          </p>
          <button onClick={() => navigate("/dashboard")} style={{
            padding: "14px 32px", borderRadius: 12, border: "none",
            background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "#fff",
            fontWeight: 700, fontSize: "1rem", cursor: "pointer",
          }}>
            Go to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (status === "already") {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f8fafc" }}>
        <div style={{ maxWidth: 440, width: "100%", textAlign: "center", background: "#fff", borderRadius: 20, padding: "48px 32px", border: "1px solid #e2e8f0" }}>
          <div style={{ fontSize: "3rem", marginBottom: 16 }}>&#9989;</div>
          <h2 style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: 8, color: "#334155" }}>Already Verified</h2>
          <p style={{ color: "#64748b", fontSize: "0.95rem", marginBottom: 24 }}>
            Your email was already verified. No action needed.
          </p>
          <button onClick={() => navigate("/dashboard")} style={{
            padding: "14px 32px", borderRadius: 12, border: "none",
            background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "#fff",
            fontWeight: 700, fontSize: "1rem", cursor: "pointer",
          }}>
            Go to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f8fafc" }}>
      <div style={{ maxWidth: 440, width: "100%", textAlign: "center", background: "#fff", borderRadius: 20, padding: "48px 32px", border: "1px solid #e2e8f0" }}>
        <div style={{ fontSize: "3rem", marginBottom: 16 }}>&#10060;</div>
        <h2 style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: 8, color: "#991b1b" }}>Verification Failed</h2>
        <p style={{ color: "#64748b", fontSize: "0.95rem", marginBottom: 24 }}>
          {errorMsg || "The verification link is invalid or has expired."}
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
          <Link to="/dashboard" style={{
            padding: "12px 24px", borderRadius: 12, border: "2px solid #e2e8f0",
            background: "#fff", color: "#64748b", fontWeight: 700, fontSize: "0.9rem",
            textDecoration: "none",
          }}>
            Dashboard
          </Link>
          <Link to="/login" style={{
            padding: "12px 24px", borderRadius: 12, border: "none",
            background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "#fff",
            fontWeight: 700, fontSize: "0.9rem", textDecoration: "none",
          }}>
            Log In
          </Link>
        </div>
      </div>
    </div>
  );
}
