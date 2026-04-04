import { type FormEvent, useState, useEffect } from "react";
import { Link, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import { useTurnstile } from "../hooks/useTurnstile";
import { GoogleSignInButton } from "../components/GoogleSignInButton";

function getErrorFlair(msg: string): { icon: string; title: string; detail: string; color: string; bg: string; border: string } {
  const m = msg.toLowerCase();
  if (m.includes("invalid email or password") || m.includes("invalid password"))
    return { icon: "🔐", title: "Incorrect credentials", detail: "Double-check your email and password and try again.", color: "#b91c1c", bg: "rgba(239,68,68,0.07)", border: "#ef4444" };
  if (m.includes("too many login") || m.includes("too many requests"))
    return { icon: "⏱️", title: "Slow down!", detail: "Too many attempts. Take a breath and try again in a moment.", color: "#92400e", bg: "rgba(245,158,11,0.08)", border: "#f59e0b" };
  if (m.includes("email is required") || m.includes("email"))
    return { icon: "📧", title: "Email needed", detail: msg, color: "#1e40af", bg: "rgba(59,130,246,0.07)", border: "#3b82f6" };
  if (m.includes("password"))
    return { icon: "🔑", title: "Password issue", detail: msg, color: "#b91c1c", bg: "rgba(239,68,68,0.07)", border: "#ef4444" };
  if (m.includes("database") || m.includes("server") || m.includes("misconfiguration"))
    return { icon: "⚙️", title: "Server hiccup", detail: "Something went wrong on our end. Please try again in a moment.", color: "#6b21a8", bg: "rgba(124,58,237,0.07)", border: "#7c3aed" };
  if (m.includes("account no longer") || m.includes("stale"))
    return { icon: "👻", title: "Session expired", detail: "Looks like your account needs a fresh login. Please sign in again.", color: "#b91c1c", bg: "rgba(239,68,68,0.07)", border: "#ef4444" };
  return { icon: "⚠️", title: "Oops!", detail: msg, color: "#b91c1c", bg: "rgba(239,68,68,0.07)", border: "#ef4444" };
}

const SOCIAL_PROOF = [
  { icon: "👕", text: "Design & sell custom tees" },
  { icon: "🇿🇦", text: "Built for South Africa" },
  { icon: "💰", text: "Zero upfront cost to start" },
  { icon: "🎨", text: "Pro design tools included" },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = (location.state as { from?: { pathname: string; search: string } })?.from;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { containerRef: turnstileRef, token: turnstileToken, reset: resetTurnstile } = useTurnstile();
  const [searchParams] = useSearchParams();

  // URL-based impersonation removed — tokens are now in HttpOnly cookies.
  // Admin impersonation should use a server-side endpoint that sets cookies directly.

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email.trim()) {
      setError("Email is required");
      return;
    }
    if (!turnstileToken) {
      setError("Please complete the verification check.");
      return;
    }
    setLoading(true);
    try {
      await login(email.trim(), password, turnstileToken);
      navigate(returnTo ? `${returnTo.pathname}${returnTo.search || ""}` : "/dashboard");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login failed. Please try again.");
      resetTurnstile();
    } finally {
      setLoading(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "0.85rem 1rem",
    fontSize: "0.95rem",
    border: "1.5px solid rgba(0,0,0,0.1)",
    borderRadius: 12,
    outline: "none",
    background: "rgba(255,255,255,0.8)",
    color: "#0f172a",
    transition: "border-color 0.2s, box-shadow 0.2s",
    fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
    boxSizing: "border-box",
  };

  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: "0.85rem",
    fontWeight: 600,
    color: "#334155",
    marginBottom: "0.4rem",
  };

  return (
    <div style={{
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      background: "radial-gradient(ellipse 80% 60% at 50% -20%, rgba(124,58,237,0.12) 0%, transparent 70%), #f8fafc",
      padding: "2rem 1rem",
      position: "relative",
      overflow: "hidden",
    }}>
      {/* Animated background orbs */}
      <motion.div
        animate={{ y: [0, -20, 0], x: [0, 10, 0] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
        style={{ position: "absolute", top: "10%", left: "5%", width: 350, height: 350, borderRadius: "50%", background: "radial-gradient(circle, rgba(124,58,237,0.08), transparent 70%)", filter: "blur(50px)", pointerEvents: "none" }}
      />
      <motion.div
        animate={{ y: [0, 15, 0], x: [0, -8, 0] }}
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut", delay: 1 }}
        style={{ position: "absolute", bottom: "10%", right: "5%", width: 400, height: 400, borderRadius: "50%", background: "radial-gradient(circle, rgba(236,72,153,0.06), transparent 70%)", filter: "blur(60px)", pointerEvents: "none" }}
      />
      <motion.div
        animate={{ y: [0, -12, 0] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut", delay: 2 }}
        style={{ position: "absolute", top: "40%", right: "25%", width: 200, height: 200, borderRadius: "50%", background: "radial-gradient(circle, rgba(245,158,11,0.05), transparent 70%)", filter: "blur(40px)", pointerEvents: "none" }}
      />

      {/* Floating decorative elements */}
      <motion.div
        animate={{ y: [0, -15, 0], rotate: [0, 10, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
        style={{ position: "absolute", top: "15%", right: "12%", fontSize: "2.5rem", opacity: 0.12, pointerEvents: "none" }}
      >👕</motion.div>
      <motion.div
        animate={{ y: [0, 12, 0], rotate: [0, -8, 0] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut", delay: 1 }}
        style={{ position: "absolute", bottom: "20%", left: "10%", fontSize: "2rem", opacity: 0.1, pointerEvents: "none" }}
      >🎨</motion.div>
      <motion.div
        animate={{ y: [0, -10, 0], rotate: [0, 5, 0] }}
        transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 2 }}
        style={{ position: "absolute", top: "60%", right: "8%", fontSize: "1.8rem", opacity: 0.1, pointerEvents: "none" }}
      >🏪</motion.div>

      <div style={{ display: "flex", alignItems: "center", gap: "3rem", maxWidth: 900, width: "100%", justifyContent: "center", position: "relative", zIndex: 10 }}>
        {/* Social proof sidebar — desktop only */}
        <motion.div
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.7, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="auth-social-proof"
          style={{
            display: "none", flexDirection: "column", gap: "1.5rem", maxWidth: 280,
          }}
        >
          <h2 style={{ fontSize: "1.6rem", fontWeight: 800, color: "#0f172a", lineHeight: 1.2, letterSpacing: "-0.02em" }}>
            Start selling{" "}
            <span style={{ background: "linear-gradient(135deg,#7c3aed,#ec4899)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
              custom tees
            </span>
          </h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {SOCIAL_PROOF.map((item, i) => (
              <motion.div
                key={item.text}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.5 + i * 0.1, duration: 0.4 }}
                style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}
              >
                <div style={{
                  width: 40, height: 40, borderRadius: 12,
                  background: "linear-gradient(135deg,#f5f3ff,#ede9fe)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: "1.1rem", flexShrink: 0,
                }}>{item.icon}</div>
                <span style={{ fontSize: "0.9rem", fontWeight: 600, color: "#475569" }}>{item.text}</span>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Auth card */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          style={{
            width: "100%",
            maxWidth: 440,
            background: "rgba(255,255,255,0.75)",
            backdropFilter: "blur(20px) saturate(180%)",
            borderRadius: 28,
            border: "1px solid rgba(255,255,255,0.6)",
            boxShadow: "0 25px 60px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.04), inset 0 1px 0 rgba(255,255,255,0.6)",
            padding: window.innerWidth <= 480 ? "1.5rem 1.25rem" : "3rem 2.5rem",
            position: "relative",
            overflow: "hidden",
          }}
        >
          {/* Animated top border gradient */}
          <div style={{
            position: "absolute", top: 0, left: 0, right: 0, height: 3,
            background: "linear-gradient(90deg,#7c3aed,#ec4899,#f59e0b,#7c3aed)",
            backgroundSize: "200% 100%",
            animation: "shimmer-sweep 3s linear infinite",
          }} />

          {/* Logo */}
          <Link to="/" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: "0.5rem", justifyContent: "center", marginBottom: "0.75rem" }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: "linear-gradient(135deg,#7c3aed,#c084fc)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 900, fontSize: 18 }}>Z</div>
            <span style={{ fontSize: "1.35rem", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.02em" }}>Zomieks</span>
          </Link>

          <p style={{ textAlign: "center", color: "#64748b", fontSize: "1rem", marginBottom: "2rem" }}>Welcome back</p>

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            {error && (() => {
              const f = getErrorFlair(error);
              return (
                <motion.div
                  key={error}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0, transition: { type: "spring", stiffness: 500, damping: 30 } }}
                  style={{
                    background: f.bg,
                    borderLeft: `3px solid ${f.border}`,
                    borderRadius: "0 12px 12px 0",
                    border: `1px solid ${f.border}30`,
                    borderLeftColor: f.border,
                    borderLeftWidth: 3,
                    padding: "0.75rem 1rem",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "0.6rem",
                  }}
                >
                  <span style={{ fontSize: "1.1rem", lineHeight: 1.3, flexShrink: 0 }}>{f.icon}</span>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "0.85rem", color: f.color, marginBottom: "0.15rem" }}>{f.title}</div>
                    <div style={{ fontSize: "0.8rem", color: f.color, opacity: 0.85, lineHeight: 1.4 }}>{f.detail}</div>
                  </div>
                </motion.div>
              );
            })()}

            <div>
              <label htmlFor="email" style={labelStyle}>Email Address</label>
              <input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoFocus
                style={inputStyle}
                onFocus={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(124,58,237,0.1)"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.1)"; e.currentTarget.style.boxShadow = "none"; }}
              />
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label htmlFor="password" style={labelStyle}>Password</label>
                <Link to="/forgot-password" style={{ fontSize: "0.8rem", color: "#7c3aed", fontWeight: 600, textDecoration: "none" }}>Forgot password?</Link>
              </div>
              <input
                id="password"
                type="password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={inputStyle}
                onFocus={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(124,58,237,0.1)"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.1)"; e.currentTarget.style.boxShadow = "none"; }}
              />
            </div>

            <div ref={turnstileRef} style={{ display: "flex", justifyContent: "center" }} />

            <motion.button
              type="submit"
              disabled={loading || !turnstileToken}
              whileHover={{ scale: loading ? 1 : 1.02, y: loading ? 0 : -1 }}
              whileTap={{ scale: loading ? 1 : 0.98 }}
              className="btn-shimmer"
              style={{
                width: "100%",
                padding: "0.9rem",
                background: (loading || !turnstileToken) ? "#a78bfa" : "linear-gradient(135deg,#7c3aed,#a855f7)",
                color: "#fff",
                border: "none",
                borderRadius: 12,
                fontWeight: 700,
                fontSize: "1rem",
                cursor: (loading || !turnstileToken) ? "not-allowed" : "pointer",
                boxShadow: "0 8px 25px rgba(124,58,237,0.3)",
                transition: "background 0.2s, box-shadow 0.3s",
                fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
                marginTop: "0.25rem",
                position: "relative",
                overflow: "hidden",
              }}
            >
              {loading ? "Signing in…" : "Sign In"}
            </motion.button>

            <p style={{ textAlign: "center", color: "#64748b", fontSize: "0.9rem", margin: 0 }}>
              Don't have an account?{" "}
              <Link to="/register" style={{ color: "#7c3aed", fontWeight: 600, textDecoration: "none" }}>Create one</Link>
            </p>
          </form>

          {/* Google Sign-In — outside form to prevent form submission */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem", marginTop: "0.5rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
              <div style={{ flex: 1, height: 1, background: "#e2e8f0" }} />
              <span style={{ color: "#94a3b8", fontSize: "0.8rem", fontWeight: 500 }}>or</span>
              <div style={{ flex: 1, height: 1, background: "#e2e8f0" }} />
            </div>
            <GoogleSignInButton text="signin_with" onError={(msg) => setError(msg)} />
          </div>
        </motion.div>
      </div>

      {/* Responsive styles for social proof sidebar */}
      <style>{`
        @media (min-width: 768px) {
          .auth-social-proof {
            display: flex !important;
          }
        }
        @keyframes shimmer-sweep {
          0% { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }
      `}</style>
    </div>
  );
}
