import { useState, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import { API_BASE } from "../lib/api";
import { useNavigate } from "react-router-dom";

export function VerifyEmailRequiredPage() {
  const { user, logout, markEmailVerified } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState(["", "", "", "", "", ""]);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  function handleCodeChange(index: number, value: string) {
    if (!/^\d*$/.test(value)) return;
    const next = [...code];
    next[index] = value.slice(-1);
    setCode(next);
    setError("");
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
    // Auto-submit when all 6 digits entered
    if (value && index === 5 && next.every(d => d)) {
      submitCode(next.join(""));
    }
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent) {
    if (e.key === "Backspace" && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  }

  function handlePaste(e: React.ClipboardEvent) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (pasted.length === 6) {
      e.preventDefault();
      const next = pasted.split("");
      setCode(next);
      inputRefs.current[5]?.focus();
      submitCode(pasted);
    }
  }

  async function submitCode(fullCode: string) {
    setVerifying(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/auth/verify-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: fullCode }),
      });
      const data = await res.json() as { ok?: boolean; error?: string; emailVerified?: string };
      const isAlready = data.error?.toLowerCase().includes("already verified");
      if (data.ok || data.emailVerified === "success" || data.emailVerified === "already" || isAlready) {
        setSuccess(true);
        markEmailVerified();
        setTimeout(() => navigate("/dashboard"), 1500);
      } else {
        setError(data.error || "Invalid code. Please try again.");
        setCode(["", "", "", "", "", ""]);
        inputRefs.current[0]?.focus();
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setVerifying(false);
    }
  }

  async function resendVerification() {
    setSending(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/auth/resend-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (res.ok) {
        setSent(true);
        setTimeout(() => setSent(false), 30000);
      } else {
        const data = await res.json().catch(() => ({ error: "Session expired" }));
        const msg = (data as { error?: string }).error || "Failed to send verification email";
        if (res.status === 401) {
          setError("Session expired. Please sign out and log in again.");
        } else {
          setError(msg);
        }
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSending(false);
    }
  }

  if (success) {
    return (
      <div style={{
        minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
        background: "linear-gradient(135deg, #f8f0ff 0%, #e8f4f8 50%, #fef3f2 100%)", padding: "20px",
      }}>
        <div style={{
          background: "white", borderRadius: "16px", padding: "48px 40px", maxWidth: "480px",
          width: "100%", textAlign: "center", boxShadow: "0 4px 24px rgba(0,0,0,0.08)",
        }}>
          <div style={{
            width: "80px", height: "80px", borderRadius: "50%",
            background: "linear-gradient(135deg, #10b981, #059669)",
            display: "flex", alignItems: "center", justifyContent: "center",
            margin: "0 auto 24px", fontSize: "36px", color: "white",
          }}>&#10003;</div>
          <h1 style={{ fontSize: "24px", fontWeight: 800, color: "#065f46", marginBottom: "12px" }}>Email Verified!</h1>
          <p style={{ color: "#6b7581", fontSize: "15px" }}>Redirecting to your dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: "linear-gradient(135deg, #f8f0ff 0%, #e8f4f8 50%, #fef3f2 100%)", padding: "20px",
    }}>
      <div style={{
        background: "white", borderRadius: "16px", padding: "48px 40px", maxWidth: "480px",
        width: "100%", textAlign: "center", boxShadow: "0 4px 24px rgba(0,0,0,0.08)",
      }}>
        <div style={{
          width: "80px", height: "80px", borderRadius: "50%",
          background: "linear-gradient(135deg, #7b2cbf, #6366f1)",
          display: "flex", alignItems: "center", justifyContent: "center",
          margin: "0 auto 24px", fontSize: "36px", color: "white",
        }}>&#9993;</div>

        <h1 style={{ fontSize: "24px", fontWeight: 800, color: "#0e1318", marginBottom: "12px" }}>
          Verify Your Email
        </h1>
        <p style={{ color: "#6b7581", fontSize: "15px", lineHeight: 1.6, marginBottom: "8px" }}>
          We sent a 6-digit code to
        </p>
        <p style={{ color: "#7b2cbf", fontWeight: 700, fontSize: "16px", marginBottom: "32px", wordBreak: "break-all" }}>
          {user?.email || "your email"}
        </p>

        {/* Code input */}
        <div style={{ display: "flex", gap: "8px", justifyContent: "center", marginBottom: "24px" }} onPaste={handlePaste}>
          {code.map((digit, i) => (
            <input
              key={i}
              ref={el => { inputRefs.current[i] = el; }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={e => handleCodeChange(i, e.target.value)}
              onKeyDown={e => handleKeyDown(i, e)}
              disabled={verifying}
              style={{
                width: "52px", height: "60px", textAlign: "center", fontSize: "24px", fontWeight: 800,
                borderRadius: "12px", border: `2px solid ${digit ? "#7b2cbf" : "#e2e8f0"}`,
                outline: "none", fontFamily: "monospace", color: "#0e1318",
                background: digit ? "rgba(123,44,191,0.04)" : "white",
                transition: "border-color 0.2s, background 0.2s",
              }}
              onFocus={e => { e.target.style.borderColor = "#7b2cbf"; }}
              onBlur={e => { if (!digit) e.target.style.borderColor = "#e2e8f0"; }}
            />
          ))}
        </div>

        {error && (
          <div style={{
            background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px",
            padding: "10px 16px", color: "#991b1b", fontSize: "14px", marginBottom: "16px",
          }}>{error}</div>
        )}

        {sent && (
          <div style={{
            background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "8px",
            padding: "10px 16px", color: "#166534", fontSize: "14px", marginBottom: "16px",
          }}>New code sent! Check your inbox.</div>
        )}

        <button
          onClick={() => { const full = code.join(""); if (full.length === 6) submitCode(full); }}
          disabled={verifying || code.some(d => !d)}
          className="btn"
          style={{
            width: "100%", padding: "14px", fontSize: "15px", marginBottom: "12px",
            opacity: verifying || code.some(d => !d) ? 0.6 : 1,
          }}
        >
          {verifying ? "Verifying..." : "Verify Email"}
        </button>

        <p style={{ color: "#9ca3af", fontSize: "13px", marginBottom: "16px" }}>
          Didn't receive the code?{" "}
          <button
            onClick={resendVerification}
            disabled={sending || sent}
            style={{
              background: "none", border: "none", color: "#7b2cbf", cursor: "pointer",
              fontWeight: 600, fontSize: "13px", textDecoration: "underline",
              opacity: sending || sent ? 0.5 : 1,
            }}
          >
            {sending ? "Sending..." : sent ? "Sent!" : "Resend code"}
          </button>
        </p>

        <button
          onClick={() => { logout(); navigate("/register"); }}
          style={{
            background: "none", border: "none", color: "#6b7581", cursor: "pointer",
            fontSize: "13px", padding: "8px",
          }}
        >
          Sign out and use a different email
        </button>

        {/* Dev-only: skip verification */}
        {import.meta.env.DEV && (
          <button
            onClick={async () => {
              try {
                const res = await fetch(`${API_BASE}/auth/dev-verify`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                });
                if (res.ok) {
                  setSuccess(true);
                  markEmailVerified();
                  setTimeout(() => navigate("/dashboard"), 1000);
                }
              } catch { /* ignore */ }
            }}
            style={{
              background: "none", border: "1px dashed #d1d5db", color: "#9ca3af", cursor: "pointer",
              fontSize: "12px", padding: "6px 12px", borderRadius: "6px", marginTop: "8px",
            }}
          >
            [Dev] Skip verification
          </button>
        )}
      </div>
    </div>
  );
}
