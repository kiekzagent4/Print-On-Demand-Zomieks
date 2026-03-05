import { useState } from "react";
import { Link } from "react-router-dom";
import { API_BASE } from "../lib/api";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      if (res.ok) {
        setSuccess(true);
      } else {
        const data = await res.json();
        setError(data.error || "Failed to request password reset");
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
          <h2>Forgot Password</h2>
          <p style={{ color: "var(--color-text-muted)" }}>Enter your email to receive a reset link</p>
        </div>

        {success ? (
          <div style={{ textAlign: "center", color: "var(--color-success)" }}>
            <p>If an account exists, a password reset link has been sent to your email.</p>
            <Link to="/login" className="btn" style={{ marginTop: "1rem", display: "inline-block" }}>
              Back to Login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {error && <div style={{ color: "var(--color-danger)", background: "var(--color-danger-light)", padding: "0.75rem", borderRadius: "var(--radius-sm)" }}>{error}</div>}
            
            <label style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
            </label>

            <button type="submit" className="btn btn-lg" disabled={loading} style={{ marginTop: "1rem" }}>
              {loading ? "Sending..." : "Send Reset Link"}
            </button>

            <div style={{ textAlign: "center", marginTop: "1rem", fontSize: "0.9rem" }}>
              <Link to="/login">Back to Login</Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
