/* ------------------------------------------------------------------ *
 *  StorefrontShell — Shared nav + footer wrapper for public pages     *
 *  Used by PublicStorefrontPage and ProductDetailPage                  *
 * ------------------------------------------------------------------ */
import { Link, useNavigate } from "react-router-dom";
import type { ReactNode } from "react";

/* ---- Types ------------------------------------------------------- */

export type ShellTheme = {
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  fontFamily: string;
  templateId: string;
  gradientEnabled: boolean;
  backgroundPattern: string;
  menuStyle: string;
  footerStyle: string;
  footerTagline: string;
  cardStyle: string;
  cardShadow: string;
  bannerOverlay: number;
};

export type ShellSettings = {
  menu: { title: string; links: string[] };
  footer: {
    trackOrderEnabled: boolean;
    socialLinks: string[];
    layoutBgColor: string;
    layoutTextColor: string;
  };
};

type StorefrontShellProps = {
  storeName: string;
  storeSlug: string | null;
  theme: ShellTheme;
  settings: ShellSettings;
  themeIsFree: boolean;
  sellerPlanCode?: string;
  children: ReactNode;
};

/* ---- Background patterns ----------------------------------------- */

const BG_PATTERNS: Record<string, string> = {
  dots: "radial-gradient(circle, rgba(0,0,0,0.05) 1px, transparent 1px)",
  grid: "linear-gradient(rgba(0,0,0,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.03) 1px, transparent 1px)",
  waves: "repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(0,0,0,0.02) 10px, rgba(0,0,0,0.02) 20px)",
};

/* ---- Component --------------------------------------------------- */

export function StorefrontShell({
  storeName,
  storeSlug,
  theme,
  settings,
  themeIsFree,
  sellerPlanCode,
  children,
}: StorefrontShellProps) {
  const navigate = useNavigate();
  const menuStyle = theme.menuStyle || "default";
  const footerStyle = theme.footerStyle || "classic";
  const footerTagline = theme.footerTagline || "";
  const patternBg = BG_PATTERNS[theme.backgroundPattern] || "";
  const patternSize = theme.backgroundPattern === "dots" ? "12px 12px" : theme.backgroundPattern === "grid" ? "20px 20px" : undefined;

  const handleNavClick = (link: string) => {
    const lower = link.toLowerCase();
    if (lower === "home") {
      if (storeSlug) navigate(`/store/${storeSlug}`);
      else window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (lower === "products") {
      document.getElementById("products-section")?.scrollIntoView({ behavior: "smooth" });
    } else if (lower.includes("track")) {
      navigate("/track-order");
    }
  };

  /* Legal links always shown in footer */
  const legalLinks = [
    { label: "Track Order", to: "/track-order" },
    { label: "Privacy Policy", to: "/policies/privacy" },
    { label: "Terms", to: "/policies/terms" },
    { label: "Refund Policy", to: "/policies/refund" },
  ];

  return (
    <div
      style={{
        fontFamily: theme.fontFamily,
        minHeight: "100vh",
        background: "#ffffff",
        color: "#1a1a1a",
        backgroundImage: patternBg || undefined,
        backgroundSize: patternSize,
      }}
    >
      {/* ---- Nav ---- */}
      <nav
        style={{
          background: menuStyle === "transparent" ? "rgba(0,0,0,0.2)" : menuStyle === "minimal" ? "transparent" : (settings.footer.layoutBgColor || theme.primaryColor),
          backdropFilter: menuStyle === "transparent" ? "blur(12px)" : undefined,
          padding: menuStyle === "centered" ? "1rem 2.5rem 0.5rem" : "1rem 2.5rem",
          display: "flex",
          flexDirection: menuStyle === "centered" ? "column" : "row",
          alignItems: "center",
          justifyContent: menuStyle === "centered" ? "center" : "space-between",
          gap: menuStyle === "centered" ? "0.5rem" : undefined,
          position: "sticky",
          top: 0,
          zIndex: 50,
          boxShadow: menuStyle === "minimal" ? "none" : "0 4px 12px rgba(0,0,0,0.05)",
          borderBottom: menuStyle === "minimal" ? "1px solid rgba(0,0,0,0.1)" : undefined,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}
          onClick={() => storeSlug && navigate(`/store/${storeSlug}`)}>
          {theme.logoUrl ? (
            <img src={theme.logoUrl} alt="Logo" style={{ height: 40, borderRadius: 6, objectFit: "contain", background: "rgba(255,255,255,0.9)", padding: "2px" }} />
          ) : (
            <span style={{ color: menuStyle === "minimal" ? "#1a1a1a" : (settings.footer.layoutTextColor || "#fff"), fontWeight: 800, fontSize: "1.5rem", letterSpacing: "-0.5px" }}>{storeName}</span>
          )}
        </div>
        <div style={{ display: "flex", gap: "2rem", alignItems: "center" }}>
          {settings.menu.links.map((link, i) => (
            <span
              key={i}
              style={{ color: menuStyle === "minimal" ? "#374151" : (settings.footer.layoutTextColor || "rgba(255,255,255,0.9)"), fontSize: "1rem", fontWeight: 500, cursor: "pointer", transition: "opacity 0.2s" }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.85")}
              onClick={() => handleNavClick(link)}
            >
              {link}
            </span>
          ))}
        </div>
      </nav>

      {/* ---- Main Content ---- */}
      {children}

      {/* ---- Footer ---- */}
      <footer
        style={{
          background: settings.footer.layoutBgColor,
          color: settings.footer.layoutTextColor,
          padding: "4rem 2rem",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "2rem",
        }}
      >
        {footerStyle === "minimal" ? (
          <div style={{ width: "100%", maxWidth: "1200px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
            <div style={{ fontSize: "0.9rem", opacity: 0.7 }}>&copy; {new Date().getFullYear()} {storeName}</div>
            <div style={{ display: "flex", gap: "1.5rem", fontSize: "0.9rem", flexWrap: "wrap" }}>
              {settings.menu.links.map((l, i) => (
                <span key={i} style={{ cursor: "pointer", opacity: 0.8 }} onClick={() => handleNavClick(l)}>{l}</span>
              ))}
              {legalLinks.map((ll) => (
                <Link key={ll.to} to={ll.to} style={{ color: "inherit", textDecoration: "none", opacity: 0.8 }}>{ll.label}</Link>
              ))}
            </div>
            {themeIsFree && sellerPlanCode !== "pro" && (
              <div style={{ fontSize: "0.85rem", opacity: 0.6 }}>Powered by <a href="/" style={{ color: "inherit", textDecoration: "none", fontWeight: 700 }}>Zomieks</a></div>
            )}
          </div>
        ) : footerStyle === "centered" ? (
          <div style={{ textAlign: "center", width: "100%", maxWidth: "600px" }}>
            <div style={{ fontSize: "1.75rem", fontWeight: 800, marginBottom: "0.75rem" }}>{storeName}</div>
            {footerTagline && <p style={{ fontSize: "1rem", opacity: 0.8, marginBottom: "1.5rem", lineHeight: 1.6 }}>{footerTagline}</p>}
            <div style={{ display: "flex", gap: "2rem", justifyContent: "center", marginBottom: "1rem", fontSize: "0.95rem", flexWrap: "wrap" }}>
              {settings.menu.links.map((l, i) => (
                <span key={i} style={{ cursor: "pointer", opacity: 0.8 }} onClick={() => handleNavClick(l)}>{l}</span>
              ))}
            </div>
            <div style={{ display: "flex", gap: "1.5rem", justifyContent: "center", marginBottom: "1.5rem", fontSize: "0.85rem", flexWrap: "wrap" }}>
              {legalLinks.map((ll) => (
                <Link key={ll.to} to={ll.to} style={{ color: "inherit", textDecoration: "none", opacity: 0.7 }}>{ll.label}</Link>
              ))}
            </div>
            <div style={{ borderTop: "1px solid currentColor", opacity: 0.3, marginBottom: "1rem" }} />
            <div style={{ fontSize: "0.85rem", opacity: 0.6 }}>
              &copy; {new Date().getFullYear()} {storeName}.
              {themeIsFree && sellerPlanCode !== "pro" && <> Powered by <a href="/" style={{ color: "inherit", textDecoration: "none", fontWeight: 700 }}>Zomieks</a></>}
            </div>
          </div>
        ) : (
          /* Classic / Columns footer */
          <>
            <div style={{ display: "flex", gap: "4rem", flexWrap: "wrap", justifyContent: "space-between", width: "100%", maxWidth: "1200px" }}>
              <div style={{ flex: 1, minWidth: "250px" }}>
                <div style={{ fontSize: "1.75rem", fontWeight: 800, color: settings.footer.layoutTextColor, marginBottom: "1rem" }}>{storeName}</div>
                <p style={{ fontSize: "1rem", lineHeight: 1.6, maxWidth: "350px", opacity: 0.8 }}>{footerTagline || "Quality custom apparel designed with passion."}</p>
              </div>

              <div style={{ display: "flex", gap: "4rem", flexWrap: "wrap" }}>
                <div>
                  <h4 style={{ color: settings.footer.layoutTextColor, marginBottom: "1.25rem", fontWeight: 600, fontSize: "1.1rem" }}>Shop</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", fontSize: "0.95rem", opacity: 0.8 }}>
                    {settings.menu.links.map((l, i) => (
                      <span key={i} style={{ cursor: "pointer" }} onClick={() => handleNavClick(l)}>{l}</span>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 style={{ color: settings.footer.layoutTextColor, marginBottom: "1.25rem", fontWeight: 600, fontSize: "1.1rem" }}>Support</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", fontSize: "0.95rem", opacity: 0.8 }}>
                    {legalLinks.map((ll) => (
                      <Link key={ll.to} to={ll.to} style={{ color: "inherit", textDecoration: "none" }}>{ll.label}</Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div style={{ width: "100%", maxWidth: "1200px", borderTop: "1px solid currentColor", opacity: 0.8, paddingTop: "2rem", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
              <div style={{ fontSize: "0.9rem", opacity: 0.7 }}>
                &copy; {new Date().getFullYear()} {storeName}. All rights reserved.
              </div>
              {themeIsFree && sellerPlanCode !== "pro" && (
                <div style={{ fontSize: "0.85rem", opacity: 0.6, fontWeight: 500 }}>
                  Powered by <a href="/" style={{ color: "inherit", textDecoration: "none", fontWeight: 700, opacity: 1 }}>Zomieks</a>
                </div>
              )}
            </div>
          </>
        )}
      </footer>
    </div>
  );
}
