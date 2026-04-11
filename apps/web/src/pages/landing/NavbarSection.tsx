import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

export function NavbarSection() {
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <nav style={{
      position: "fixed", top: 0, left: 0, right: 0, zIndex: 100,
      backgroundColor: "rgba(255,255,255,0.85)", backdropFilter: "blur(20px) saturate(180%)",
      borderBottom: "1px solid rgba(0,0,0,0.06)",
    }}>
      <div style={{
        maxWidth: 1280, margin: "0 auto", padding: "0.75rem 1.25rem",
        display: "flex", justifyContent: "space-between", alignItems: "center",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "2.5rem" }}>
          <Link to="/" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: "linear-gradient(135deg,#7c3aed,#c084fc)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 900, fontSize: 16 }}>Z</div>
            <span style={{ fontSize: "1.25rem", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.02em" }}>Zomieks</span>
          </Link>
          <div className="landing-nav-links" style={{ gap: "1.75rem" }}>
            {[
              { label: "Features", href: "#features" },
              { label: "How It Works", href: "#how-it-works" },
              { label: "Pricing", href: "#pricing" },
              // { label: "Partners", href: "#print-partners" }, // [PARTNER FEATURE HIDDEN]
            ].map((link) => (
              <a key={link.label} href={link.href} style={{ textDecoration: "none", color: "#475569", fontWeight: 500, fontSize: "0.9rem", transition: "color 0.2s" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "#0f172a")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "#475569")}
              >{link.label}</a>
            ))}
          </div>
        </div>
        <div className="landing-nav-actions" style={{ gap: "0.75rem", alignItems: "center" }}>
          {user ? (
            <Link to="/dashboard" style={{
              padding: "0.6rem 1.5rem", background: "linear-gradient(135deg,#7c3aed,#a855f7)", color: "#fff",
              borderRadius: 10, textDecoration: "none", fontWeight: 600, fontSize: "0.9rem",
              boxShadow: "0 4px 14px rgba(124,58,237,0.4)", transition: "transform 0.2s, box-shadow 0.2s",
            }}>Dashboard</Link>
          ) : (
            <>
              <Link to="/login" style={{ textDecoration: "none", color: "#475569", fontWeight: 600, fontSize: "0.9rem", padding: "0.6rem 1rem" }}>Log in</Link>
              <Link to="/register" style={{
                padding: "0.6rem 1.5rem", background: "linear-gradient(135deg,#7c3aed,#a855f7)", color: "#fff",
                borderRadius: 10, textDecoration: "none", fontWeight: 600, fontSize: "0.9rem",
                boxShadow: "0 4px 14px rgba(124,58,237,0.4)", transition: "transform 0.2s",
              }}>Sign up free</Link>
            </>
          )}
        </div>
        {/* Mobile hamburger button — hidden on desktop via CSS */}
        <button
          type="button"
          className="landing-mobile-menu-btn"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label="Toggle menu"
          style={{
            background: "none", border: "none", cursor: "pointer",
            padding: "0.75rem", fontSize: "1.5rem", color: "#0f172a", lineHeight: 1,
            minWidth: 44, minHeight: 44,
          }}
        >
          {mobileMenuOpen ? "✕" : "☰"}
        </button>
      </div>

      {/* Mobile dropdown menu — hidden on desktop via CSS, controlled by state on mobile */}
      {mobileMenuOpen && (
        <div className="landing-mobile-menu" style={{
          flexDirection: "column", gap: "0.5rem",
          padding: "1rem 1.25rem 1.25rem", background: "rgba(255,255,255,0.97)",
          borderTop: "1px solid rgba(0,0,0,0.06)", backdropFilter: "blur(20px)",
        }}>
          {[
            { label: "Features", href: "#features" },
            { label: "How It Works", href: "#how-it-works" },
            { label: "Pricing", href: "#pricing" },
            // { label: "Partners", href: "#print-partners" }, // [PARTNER FEATURE HIDDEN]
          ].map((link) => (
            <a key={link.label} href={link.href} onClick={() => setMobileMenuOpen(false)}
              style={{ textDecoration: "none", color: "#475569", fontWeight: 600, fontSize: "1rem", padding: "0.6rem 0" }}>
              {link.label}
            </a>
          ))}
          <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.5rem" }}>
            {user ? (
              <Link to="/dashboard" onClick={() => setMobileMenuOpen(false)} style={{
                flex: 1, textAlign: "center", padding: "0.7rem 1.5rem", background: "linear-gradient(135deg,#7c3aed,#a855f7)",
                color: "#fff", borderRadius: 10, textDecoration: "none", fontWeight: 600, fontSize: "0.9rem",
              }}>Dashboard</Link>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileMenuOpen(false)} style={{
                  flex: 1, textAlign: "center", textDecoration: "none", color: "#475569", fontWeight: 600,
                  fontSize: "0.9rem", padding: "0.7rem 1rem", borderRadius: 10, border: "1px solid rgba(0,0,0,0.1)",
                }}>Log in</Link>
                <Link to="/register" onClick={() => setMobileMenuOpen(false)} style={{
                  flex: 1, textAlign: "center", padding: "0.7rem 1.5rem", background: "linear-gradient(135deg,#7c3aed,#a855f7)",
                  color: "#fff", borderRadius: 10, textDecoration: "none", fontWeight: 600, fontSize: "0.9rem",
                }}>Sign up free</Link>
              </>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
