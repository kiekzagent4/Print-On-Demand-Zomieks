import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function AdminLoginPage() {
  const { adminLogin } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !passphrase.trim()) {
      setError("Email and passphrase are required");
      return;
    }
    setLoading(true);
    try {
      await adminLogin(email.trim(), passphrase.trim());
      navigate("/admin");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Invalid admin credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-card__logo">Zomieks</div>
        <p className="auth-card__title">Admin Access</p>

        <form className="auth-form" onSubmit={handleSubmit}>
          {error && (
            <div style={{ background: "var(--color-danger-light)", color: "var(--color-danger)", padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", fontSize: "0.85rem" }}>
              {error}
            </div>
          )}

          <div>
            <label htmlFor="admin-email">Admin Email</label>
            <input
              id="admin-email"
              type="email"
              placeholder="admin@zomieks.co.za"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus
            />
          </div>

          <div>
            <label htmlFor="admin-passphrase">Passphrase</label>
            <input
              id="admin-passphrase"
              type="password"
              placeholder="Enter admin passphrase"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-full btn-lg" disabled={loading}>
            {loading ? "Authenticating…" : "Sign In as Admin"}
          </button>
        </form>
      </div>
    </div>
  );
}
