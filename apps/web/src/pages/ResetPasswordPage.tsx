import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { API_BASE } from "../lib/api";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!token) {
    return (
      <div style={{ padding: "4rem", textAlign: "center" }}>
        <h2>Invalid Link</h2>
        <p>No reset token provided.</p>
        <Link to="/login" className="btn">Back to Login</Link>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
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
        const data = await res.json();
        setError(data.error || "Failed to reset password");
      }
    } catch {
      setError("Network or server error.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: "var(--color-surface-hover)"
    }}>
      <div className="ana-card" style={{ maxWidth: 400, width: "100%" }}>
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <h2>Reset Password</h2>
          <p style={{ color: "var(--color-text-muted)" }}>Enter your new password below</p>
        </div>

        {success ? (
          <div style={{ textAlign: "center", color: "var(--color-success)" }}>
            <p>Your password has been successfully reset.</p>
            <Link to="/login" className="btn" style={{ marginTop: "1rem", display: "inline-block" }}>
              Log In Now
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {error && <div style={{ color: "var(--color-danger)", background: "var(--color-danger-light)", padding: "0.75rem", borderRadius: "var(--radius-sm)" }}>{error}</div>}
            
            <label style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>New Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={8}
              />
            </label>

            <button type="submit" className="btn btn-lg" disabled={loading} style={{ marginTop: "1rem" }}>
              {loading ? "Resetting..." : "Reset Password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
