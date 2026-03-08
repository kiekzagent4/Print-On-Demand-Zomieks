import { type FormEvent, useState, useCallback, useEffect, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import { API_BASE } from "../lib/api";

function getRegErrorFlair(msg: string): { icon: string; title: string; detail: string; color: string; bg: string; border: string } {
  const m = msg.toLowerCase();
  if (m.includes("store url is already taken") || m.includes("already taken"))
    return { icon: "🏪", title: "Store name taken", detail: "That store URL is already claimed. Try adding your city or a number.", color: "#92400e", bg: "rgba(245,158,11,0.08)", border: "#f59e0b" };
  if (m.includes("email already exists") || m.includes("already exists"))
    return { icon: "📬", title: "Email in use", detail: "An account with this email exists. Try logging in instead.", color: "#1e40af", bg: "rgba(59,130,246,0.07)", border: "#3b82f6" };
  if (m.includes("password") && m.includes("8"))
    return { icon: "🔑", title: "Password too short", detail: "Your password needs to be at least 8 characters long.", color: "#b91c1c", bg: "rgba(239,68,68,0.07)", border: "#ef4444" };
  if (m.includes("valid email"))
    return { icon: "📧", title: "Check your email", detail: "That doesn't look like a valid email address.", color: "#1e40af", bg: "rgba(59,130,246,0.07)", border: "#3b82f6" };
  if (m.includes("store url must be") || m.includes("3-40"))
    return { icon: "🔗", title: "Invalid store URL", detail: msg, color: "#92400e", bg: "rgba(245,158,11,0.08)", border: "#f59e0b" };
  if (m.includes("required") || m.includes("all fields"))
    return { icon: "📝", title: "Missing info", detail: "Please fill in all fields before continuing.", color: "#b91c1c", bg: "rgba(239,68,68,0.07)", border: "#ef4444" };
  if (m.includes("too many"))
    return { icon: "⏱️", title: "Slow down!", detail: "Too many attempts. Please wait a moment.", color: "#92400e", bg: "rgba(245,158,11,0.08)", border: "#f59e0b" };
  if (m.includes("database") || m.includes("server") || m.includes("misconfiguration"))
    return { icon: "⚙️", title: "Server hiccup", detail: "Something went wrong on our end. Please try again shortly.", color: "#6b21a8", bg: "rgba(124,58,237,0.07)", border: "#7c3aed" };
  return { icon: "⚠️", title: "Something's off", detail: msg, color: "#b91c1c", bg: "rgba(239,68,68,0.07)", border: "#ef4444" };
}

const PASSWORD_LEVELS = [
  { label: "Weak", color: "#ef4444", width: "25%" },
  { label: "Fair", color: "#f59e0b", width: "50%" },
  { label: "Good", color: "#3b82f6", width: "75%" },
  { label: "Strong", color: "#10b981", width: "100%" },
];

function getPasswordStrength(pw: string): number {
  if (!pw) return -1;
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return Math.min(score - 1, 3);
}

const SOCIAL_PROOF = [
  { icon: "🚀", text: "Setup in under 5 minutes" },
  { icon: "💳", text: "No credit card needed" },
  { icon: "👕", text: "Design & sell instantly" },
  { icon: "🇿🇦", text: "Built for SA creators" },
];

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [storeSlug, setStoreSlug] = useState("");
  const [referralCode, setReferralCode] = useState(searchParams.get("ref") || "");
  const [slugStatus, setSlugStatus] = useState<"idle" | "checking" | "available" | "taken">("idle");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const slugTimer = useRef<ReturnType<typeof setTimeout>>();

  const pwStrength = getPasswordStrength(password);

  // Debounced slug availability check
  const checkSlug = useCallback((raw: string) => {
    const slug = raw.toLowerCase().replace(/[^a-z0-9-]/g, "");
    setStoreSlug(slug);
    if (slug.length < 3) {
      setSlugStatus("idle");
      return;
    }
    setSlugStatus("checking");
    if (slugTimer.current) clearTimeout(slugTimer.current);
    slugTimer.current = setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/check-slug/${slug}`);
        const data = await res.json() as { available: boolean };
        setSlugStatus(data.available ? "available" : "taken");
      } catch {
        setSlugStatus("idle");
      }
    }, 400);
  }, []);

  useEffect(() => () => { if (slugTimer.current) clearTimeout(slugTimer.current); }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim() || !email.trim() || !storeSlug.trim()) {
      setError("All fields are required.");
      return;
    }
    if (storeSlug.length < 3) {
      setError("Store URL must be at least 3 characters.");
      return;
    }
    if (slugStatus === "taken") {
      setError("That store URL is already taken. Pick another.");
      return;
    }
    setLoading(true);
    try {
      await register(name.trim(), email.trim(), password, storeSlug, referralCode.trim() || undefined);
      navigate("/dashboard");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Registration failed.");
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
        animate={{ y: [0, -18, 0], x: [0, 8, 0] }}
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        style={{ position: "absolute", top: "5%", right: "8%", width: 350, height: 350, borderRadius: "50%", background: "radial-gradient(circle, rgba(124,58,237,0.08), transparent 70%)", filter: "blur(50px)", pointerEvents: "none" }}
      />
      <motion.div
        animate={{ y: [0, 14, 0], x: [0, -6, 0] }}
        transition={{ duration: 11, repeat: Infinity, ease: "easeInOut", delay: 1 }}
        style={{ position: "absolute", bottom: "10%", left: "5%", width: 400, height: 400, borderRadius: "50%", background: "radial-gradient(circle, rgba(236,72,153,0.06), transparent 70%)", filter: "blur(60px)", pointerEvents: "none" }}
      />
      <motion.div
        animate={{ y: [0, -10, 0] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut", delay: 2 }}
        style={{ position: "absolute", top: "50%", left: "50%", width: 250, height: 250, borderRadius: "50%", background: "radial-gradient(circle, rgba(59,130,246,0.05), transparent 70%)", filter: "blur(40px)", pointerEvents: "none" }}
      />

      {/* Floating decorative elements */}
      <motion.div
        animate={{ y: [0, -12, 0], rotate: [0, 8, 0] }}
        transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        style={{ position: "absolute", top: "18%", left: "8%", fontSize: "2.5rem", opacity: 0.12, pointerEvents: "none" }}
      >🎨</motion.div>
      <motion.div
        animate={{ y: [0, 10, 0], rotate: [0, -6, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut", delay: 1.5 }}
        style={{ position: "absolute", bottom: "25%", right: "10%", fontSize: "2rem", opacity: 0.1, pointerEvents: "none" }}
      >💰</motion.div>
      <motion.div
        animate={{ y: [0, -8, 0], rotate: [0, 5, 0] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
        style={{ position: "absolute", top: "55%", left: "12%", fontSize: "1.8rem", opacity: 0.1, pointerEvents: "none" }}
      >🚀</motion.div>

      <div style={{ display: "flex", alignItems: "center", gap: "3rem", maxWidth: 950, width: "100%", justifyContent: "center", position: "relative", zIndex: 10 }}>
        {/* Social proof sidebar — desktop only */}
        <motion.div
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.7, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="auth-social-proof"
          style={{
            display: "none", flexDirection: "column", gap: "1.75rem", maxWidth: 280,
          }}
        >
          <div>
            <h2 style={{ fontSize: "1.6rem", fontWeight: 800, color: "#0f172a", lineHeight: 1.2, letterSpacing: "-0.02em", marginBottom: "0.5rem" }}>
              Start selling{" "}
              <span style={{ background: "linear-gradient(135deg,#7c3aed,#ec4899)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                in minutes
              </span>
            </h2>
            <p style={{ color: "#64748b", fontSize: "0.9rem", lineHeight: 1.6 }}>
              Design custom t-shirts, launch your store, and start earning — completely free.
            </p>
          </div>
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
            maxWidth: 480,
            background: "rgba(255,255,255,0.75)",
            backdropFilter: "blur(20px) saturate(180%)",
            borderRadius: 28,
            border: "1px solid rgba(255,255,255,0.6)",
            boxShadow: "0 25px 60px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.04), inset 0 1px 0 rgba(255,255,255,0.6)",
            padding: "2.5rem 2.5rem 3rem",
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

          <p style={{ textAlign: "center", color: "#64748b", fontSize: "1rem", marginBottom: "1.75rem" }}>Start selling in minutes</p>

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1.1rem" }}>
            {error && (() => {
              const f = getRegErrorFlair(error);
              return (
                <motion.div
                  key={error}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0, transition: { type: "spring", stiffness: 500, damping: 30 } }}
                  style={{
                    background: f.bg,
                    border: `1px solid ${f.border}30`,
                    borderLeftColor: f.border,
                    borderLeftWidth: 3,
                    borderLeftStyle: "solid",
                    borderRadius: "0 12px 12px 0",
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
              <label htmlFor="name" style={labelStyle}>Full Name</label>
              <input
                id="name"
                type="text"
                placeholder="John Doe"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                style={inputStyle}
                onFocus={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(124,58,237,0.1)"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.1)"; e.currentTarget.style.boxShadow = "none"; }}
              />
            </div>

            <div>
              <label htmlFor="reg-email" style={labelStyle}>Email Address</label>
              <input
                id="reg-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={inputStyle}
                onFocus={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(124,58,237,0.1)"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.1)"; e.currentTarget.style.boxShadow = "none"; }}
              />
            </div>

            <div>
              <label htmlFor="reg-password" style={labelStyle}>Password</label>
              <input
                id="reg-password"
                type="password"
                placeholder="Create password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={inputStyle}
                onFocus={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(124,58,237,0.1)"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.1)"; e.currentTarget.style.boxShadow = "none"; }}
              />
              {/* Password strength indicator */}
              {password.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  style={{ marginTop: "0.5rem" }}
                >
                  <div style={{ display: "flex", gap: "0.25rem", marginBottom: "0.25rem" }}>
                    {PASSWORD_LEVELS.map((level, li) => (
                      <div
                        key={level.label}
                        style={{
                          height: 4, flex: 1, borderRadius: 2,
                          background: li <= pwStrength ? PASSWORD_LEVELS[Math.max(pwStrength, 0)].color : "#e2e8f0",
                          transition: "background 0.3s ease",
                        }}
                      />
                    ))}
                  </div>
                  {pwStrength >= 0 && (
                    <span style={{ fontSize: "0.75rem", fontWeight: 600, color: PASSWORD_LEVELS[pwStrength].color }}>
                      {PASSWORD_LEVELS[pwStrength].label}
                    </span>
                  )}
                </motion.div>
              )}
            </div>

            <div>
              <label htmlFor="store-slug" style={labelStyle}>Your Store URL</label>
              <div style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
                <span style={{ color: "#94a3b8", fontSize: "0.85rem", whiteSpace: "nowrap", fontWeight: 500 }}>zomieks.co.za/store/</span>
                <input
                  id="store-slug"
                  type="text"
                  placeholder="my-store"
                  value={storeSlug}
                  onChange={(e) => checkSlug(e.target.value)}
                  style={{ ...inputStyle, flex: 1 }}
                  onFocus={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(124,58,237,0.1)"; }}
                  onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.1)"; e.currentTarget.style.boxShadow = "none"; }}
                />
              </div>
              {slugStatus === "checking" && (
                <motion.small
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  style={{ color: "#94a3b8", fontSize: "0.8rem", marginTop: "0.3rem", display: "block" }}
                >Checking…</motion.small>
              )}
              {slugStatus === "available" && (
                <motion.small
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  style={{ color: "#059669", fontSize: "0.8rem", fontWeight: 600, marginTop: "0.3rem", display: "block" }}
                >✓ Available</motion.small>
              )}
              {slugStatus === "taken" && (
                <motion.small
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  style={{ color: "#dc2626", fontSize: "0.8rem", fontWeight: 600, marginTop: "0.3rem", display: "block" }}
                >✗ Already taken</motion.small>
              )}
            </div>

            <div>
              <label htmlFor="referral-code" style={labelStyle}>Referral Code <span style={{ fontWeight: 400, color: "#94a3b8" }}>(optional)</span></label>
              <input
                id="referral-code"
                type="text"
                placeholder="REF-XXXX-XXXX"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                style={inputStyle}
                onFocus={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(124,58,237,0.1)"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.1)"; e.currentTarget.style.boxShadow = "none"; }}
              />
              {referralCode && (
                <small style={{ color: "#059669", fontSize: "0.8rem", marginTop: "0.3rem", display: "block" }}>
                  You'll be linked to the referrer's account
                </small>
              )}
            </div>

            <motion.button
              type="submit"
              disabled={loading}
              whileHover={{ scale: loading ? 1 : 1.02, y: loading ? 0 : -1 }}
              whileTap={{ scale: loading ? 1 : 0.98 }}
              className="btn-shimmer"
              style={{
                width: "100%",
                padding: "0.9rem",
                background: loading ? "#a78bfa" : "linear-gradient(135deg,#7c3aed,#a855f7)",
                color: "#fff",
                border: "none",
                borderRadius: 12,
                fontWeight: 700,
                fontSize: "1rem",
                cursor: loading ? "not-allowed" : "pointer",
                boxShadow: "0 8px 25px rgba(124,58,237,0.3)",
                transition: "background 0.2s, box-shadow 0.3s",
                fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
                marginTop: "0.25rem",
                position: "relative",
                overflow: "hidden",
              }}
            >
              {loading ? "Creating…" : "Create My Store"}
            </motion.button>

            <p style={{ textAlign: "center", color: "#64748b", fontSize: "0.9rem", margin: 0 }}>
              Already have an account?{" "}
              <Link to="/login" style={{ color: "#7c3aed", fontWeight: 600, textDecoration: "none" }}>Sign in</Link>
            </p>
          </form>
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
