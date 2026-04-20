import { Link } from "react-router-dom";

interface FooterSectionProps {
  onShowLuluEgg: () => void;
}

export function FooterSection({ onShowLuluEgg }: FooterSectionProps) {
  return (
    <footer style={{ background: "#0f172a", color: "#fff", padding: "4rem 2rem 2rem" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        {/* Top */}
        <div className="landing-footer-grid" style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr", gap: "3rem", marginBottom: "3rem" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: "linear-gradient(135deg,#7c3aed,#c084fc)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 900, fontSize: 16 }}>Z</div>
              <span style={{ fontSize: "1.25rem", fontWeight: 800 }}>Zomieks</span>
            </div>
            <p style={{ color: "#94a3b8", lineHeight: 1.7, maxWidth: 300, fontSize: "0.9rem" }}>
              The easiest way to design, launch, and sell custom apparel in South Africa.
            </p>
          </div>
          <div>
            <h4 style={{ fontWeight: 700, marginBottom: "1rem", fontSize: "0.85rem", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em" }}>Product</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <a href="#features" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Features</a>
              <a href="#how-it-works" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>How It Works</a>
              <a href="#pricing" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Pricing</a>
            </div>
          </div>
          <div>
            <h4 style={{ fontWeight: 700, marginBottom: "1rem", fontSize: "0.85rem", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em" }}>Company</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <Link to="/policies/terms" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Terms</Link>
              <Link to="/policies/privacy" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Privacy</Link>
              <Link to="/policies/refund" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Refund Policy</Link>
              <Link to="/refund" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Request Refund</Link>
            </div>
          </div>
          <div>
            <h4 style={{ fontWeight: 700, marginBottom: "1rem", fontSize: "0.85rem", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em" }}>Get Started</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <Link to="/register" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Sign Up</Link>
              <Link to="/login" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Log In</Link>
              <a href="#how-it-works" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>How It Works</a>
            </div>
          </div>
        </div>

        {/* Divider */}
        <div style={{ height: 1, background: "rgba(255,255,255,0.08)", marginBottom: "2rem" }} />

        {/* Bottom */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
          <p style={{ color: "#64748b", fontSize: "0.85rem", margin: 0 }}>
            &copy; {new Date().getFullYear()} Zomieks. All rights reserved. Built with{" "}<span className="lulu-heart" onClick={onShowLuluEgg} title="psst… click me 🤫">♥</span>{" "}for South African creators.
          </p>
          <div style={{ display: "flex", gap: "1.5rem", alignItems: "center" }}>
            <a
              href="https://github.com/zomieks/ZomieksPOD"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "#64748b", fontSize: "0.85rem", textDecoration: "none" }}
            >
              Source (AGPL-3.0)
            </a>
            <span style={{ color: "#64748b", fontSize: "0.85rem" }}>🇿🇦 South Africa</span>
            <span style={{ color: "#64748b", fontSize: "0.85rem" }}>ZAR</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
