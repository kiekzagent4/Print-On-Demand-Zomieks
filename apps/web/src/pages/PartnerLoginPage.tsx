import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../lib/api";

export function PartnerLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${API_BASE}/partner/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login failed");

      localStorage.setItem("partner_token", data.token);
      localStorage.setItem("partner_name", data.name || "");
      localStorage.setItem("partner_id", data.partnerId || "");

      if (!data.contractSigned) {
        navigate("/partner/contract");
      } else {
        navigate("/partner/dashboard");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: "linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4338ca 100%)",
      padding: "1rem",
    }}>
      <div style={{
        width: "100%", maxWidth: 420, background: "white", borderRadius: 20,
        padding: "2.5rem", boxShadow: "0 25px 50px rgba(0,0,0,0.3)",
      }}>
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <div style={{ fontSize: "2rem", fontWeight: 800, background: "linear-gradient(135deg, #4338ca, #7c3aed)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Zomieks
          </div>
          <div style={{ fontSize: "0.85rem", color: "#6b7280", marginTop: 4 }}>
            Printing Partner Portal
          </div>
        </div>

        {error && (
          <div style={{
            padding: "0.75rem 1rem", marginBottom: "1rem", borderRadius: 10,
            background: "rgba(239,68,68,0.08)", color: "#dc2626", fontSize: "0.85rem",
            border: "1px solid rgba(239,68,68,0.15)",
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleLogin}>
          <div style={{ marginBottom: "1rem" }}>
            <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 600, color: "#374151", marginBottom: 6 }}>
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="partner@company.com"
              style={{
                width: "100%", padding: "0.75rem 1rem", borderRadius: 10,
                border: "1.5px solid #e5e7eb", fontSize: "0.95rem",
                outline: "none", transition: "border 0.2s",
                boxSizing: "border-box",
              }}
            />
          </div>

          <div style={{ marginBottom: "1.5rem" }}>
            <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 600, color: "#374151", marginBottom: 6 }}>
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="Enter your password"
              style={{
                width: "100%", padding: "0.75rem 1rem", borderRadius: 10,
                border: "1.5px solid #e5e7eb", fontSize: "0.95rem",
                outline: "none", transition: "border 0.2s",
                boxSizing: "border-box",
              }}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%", padding: "0.85rem", borderRadius: 12,
              background: "linear-gradient(135deg, #4338ca, #7c3aed)",
              color: "white", fontWeight: 700, fontSize: "0.95rem",
              border: "none", cursor: loading ? "wait" : "pointer",
              opacity: loading ? 0.7 : 1, transition: "all 0.2s",
            }}
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div style={{ textAlign: "center", marginTop: "1.5rem", fontSize: "0.82rem", color: "#9ca3af" }}>
          Access is provided by the platform administrator.
        </div>
      </div>
    </div>
  );
}
