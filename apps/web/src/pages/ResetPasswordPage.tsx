import { useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { API_BASE } from "../lib/api";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!token) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f8fafc" }}>
        <div style={{ maxWidth: 440, width: "100%", textAlign: "center", background: "#fff", borderRadius: 20, padding: "48px 32px", border: "1px solid #e2e8f0" }}>
          <div style={{ fontSize: "3rem", marginBottom: 16 }}>&#128279;</div>
          <h2 style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: 8, color: "#991b1b" }}>Invalid Link</h2>
          <p style={{ color: "#64748b", fontSize: "0.95rem", marginBottom: 24 }}>
            No reset token was provided. Please request a new password reset.
          </p>
          <Link to="/forgot-password" style={{
            display: "inline-block", padding: "12px 28px", borderRadius: 12, border: "none",
            background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "#fff",
            fontWeight: 700, fontSize: "0.9rem", textDecoration: "none",
          }}>
            Request Reset
          </Link>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!/[A-Z]/.test(password)) {
      setError("Password must contain at least one uppercase letter.");
      return;
    }
    if (!/[0-9]/.test(password)) {
      setError("Password must contain at least one number.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: password }),
      });

      if (res.ok) {
        setSuccess(true);
      } else {
        const data = (await res.json()) as { error?: string };
        setError(data.error || "Failed to reset password. The link may have expired.");
      }
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: "#f8fafc",
    }}>
      <div style={{
        maxWidth: 440, width: "100%", background: "#fff", borderRadius: 20,
        padding: "48px 32px", border: "1px solid #e2e8f0",
        boxShadow: "0 4px 24px rgba(0,0,0,0.06)",
      }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div style={{ fontSize: "2.5rem", marginBottom: 12 }}>&#128274;</div>
          <h2 style={{ fontSize: "1.5rem", fontWeight: 800, margin: "0 0 8px", color: "#0f172a" }}>Reset Password</h2>
          <p style={{ color: "#64748b", fontSize: "0.92rem", margin: 0 }}>Enter your new password below</p>
        </div>

        {success ? (
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: "3rem", marginBottom: 16, color: "#16a34a" }}>&#10003;</div>
            <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "#065f46", marginBottom: 8 }}>Password Reset!</h3>
            <p style={{ color: "#64748b", fontSize: "0.92rem", marginBottom: 24 }}>
              Your password has been successfully reset.
            </p>
            <button onClick={() => navigate("/login")} style={{
              padding: "14px 32px", borderRadius: 12, border: "none",
              background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "#fff",
              fontWeight: 700, fontSize: "1rem", cursor: "pointer", width: "100%",
            }}>
              Log In Now
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {error && (
              <div style={{
                padding: "12px 16px", borderRadius: 12,
                background: "#fef2f2", color: "#991b1b", fontSize: "0.88rem",
                fontWeight: 500, border: "1px solid #fca5a5",
              }}>
                {error}
              </div>
            )}

            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontWeight: 600, fontSize: "0.85rem", color: "#334155" }}>New Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars, 1 uppercase, 1 number"
                required
                minLength={8}
                style={{
                  padding: "12px 16px", borderRadius: 12, border: "2px solid #e2e8f0",
                  fontSize: "0.95rem", outline: "none", transition: "border-color 0.15s",
                }}
                onFocus={(e) => e.currentTarget.style.borderColor = "#7c3aed"}
                onBlur={(e) => e.currentTarget.style.borderColor = "#e2e8f0"}
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontWeight: 600, fontSize: "0.85rem", color: "#334155" }}>Confirm Password</span>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                required
                minLength={8}
                style={{
                  padding: "12px 16px", borderRadius: 12, border: "2px solid #e2e8f0",
                  fontSize: "0.95rem", outline: "none", transition: "border-color 0.15s",
                }}
                onFocus={(e) => e.currentTarget.style.borderColor = "#7c3aed"}
                onBlur={(e) => e.currentTarget.style.borderColor = "#e2e8f0"}
              />
            </label>

            <button type="submit" disabled={loading} style={{
              marginTop: 8, padding: "14px 24px", borderRadius: 12, border: "none",
              background: loading ? "#cbd5e1" : "linear-gradient(135deg, #7c3aed, #a855f7)",
              color: "#fff", fontWeight: 700, fontSize: "1rem",
              cursor: loading ? "wait" : "pointer", width: "100%",
            }}>
              {loading ? "Resetting..." : "Reset Password"}
            </button>

            <p style={{ textAlign: "center", fontSize: "0.82rem", color: "#94a3b8", margin: "8px 0 0" }}>
              Remember your password?{" "}
              <Link to="/login" style={{ color: "#7c3aed", fontWeight: 600, textDecoration: "none" }}>Log in</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
