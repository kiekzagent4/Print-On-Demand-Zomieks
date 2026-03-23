/* ------------------------------------------------------------------ *
 *  StorefrontShell — Shared nav + footer wrapper for public pages     *
 *  Used by PublicStorefrontPage and ProductDetailPage                  *
 * ------------------------------------------------------------------ */
import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { ReactNode } from "react";
import { CartIcon } from "./CartIcon";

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
    newsletterEnabled?: boolean;
    socialMediaLinks?: { instagram?: string; tiktok?: string; twitter?: string; facebook?: string };
    footerColumns?: { title: string; links: { label: string; url: string }[] }[];
  };
  announcement?: {
    enabled: boolean;
    text: string;
    link: string;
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

/* ---- Social media SVG icons -------------------------------------- */
const SocialIcon = ({ type, size = 20 }: { type: string; size?: number }) => {
  const paths: Record<string, string> = {
    instagram: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z",
    tiktok: "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z",
    twitter: "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z",
    facebook: "M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z",
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" style={{ display: "block" }}>
      <path d={paths[type] || ""} />
    </svg>
  );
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

  /* Scroll shadow state for sticky nav */
  const [scrolled, setScrolled] = useState(false);

  /* Mobile menu state */
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  /* Search state */
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  /* Announcement bar state */
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);

  /* Newsletter state */
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterSubmitted, setNewsletterSubmitted] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  /* Close mobile menu on route change */
  useEffect(() => {
    setMobileMenuOpen(false);
    setSearchOpen(false);
  }, [storeSlug]);

  const handleNavClick = useCallback((link: string) => {
    const lower = link.toLowerCase();
    setMobileMenuOpen(false);
    if (lower === "home") {
      if (storeSlug) navigate(`/store/${storeSlug}`);
      else window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (lower === "products") {
      document.getElementById("products-section")?.scrollIntoView({ behavior: "smooth" });
    } else if (lower.includes("track")) {
      navigate("/track-order");
    }
  }, [storeSlug, navigate]);

  const handleSearch = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim() && storeSlug) {
      navigate(`/store/${storeSlug}?search=${encodeURIComponent(searchQuery.trim())}`);
      setSearchOpen(false);
      setSearchQuery("");
      setMobileMenuOpen(false);
    }
  }, [searchQuery, storeSlug, navigate]);

  const navTextColor = menuStyle === "minimal" ? "#374151" : (settings.footer.layoutTextColor || "#fff");

  /* Legal links always shown in footer */
  const legalLinks = [
    { label: "Track Order", to: "/track-order" },
    { label: "Request Refund", to: "/refund" },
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
      {/* ---- Announcement Bar ---- */}
      {settings.announcement?.enabled && settings.announcement.text && !announcementDismissed && (
        <div style={{
          background: theme.primaryColor,
          color: "#fff",
          padding: "0.5rem clamp(1rem, 4vw, 2.5rem)",
          fontSize: "0.85rem",
          fontWeight: 500,
          textAlign: "center",
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "0.5rem",
        }}>
          {settings.announcement.link ? (
            <a href={settings.announcement.link} style={{ color: "#fff", textDecoration: "underline" }}>
              {settings.announcement.text}
            </a>
          ) : (
            <span>{settings.announcement.text}</span>
          )}
          <button
            type="button"
            onClick={() => setAnnouncementDismissed(true)}
            style={{
              position: "absolute",
              right: 12,
              top: "50%",
              transform: "translateY(-50%)",
              background: "none",
              border: "none",
              color: "#fff",
              fontSize: "1rem",
              cursor: "pointer",
              opacity: 0.7,
              padding: "2px 6px",
              lineHeight: 1,
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* ---- Nav ---- */}
      <nav
        aria-label="Store navigation"
        style={{
          background: menuStyle === "transparent" ? "rgba(0,0,0,0.2)" : menuStyle === "minimal" ? "transparent" : (settings.footer.layoutBgColor || theme.primaryColor),
          backdropFilter: menuStyle === "transparent" ? "blur(12px)" : undefined,
          padding: menuStyle === "centered" ? "0.75rem clamp(1rem, 4vw, 2.5rem) 0.5rem" : "0.75rem clamp(1rem, 4vw, 2.5rem)",
          display: "flex",
          flexDirection: menuStyle === "centered" ? "column" : "row",
          alignItems: "center",
          justifyContent: menuStyle === "centered" ? "center" : "space-between",
          gap: menuStyle === "centered" ? "0.5rem" : undefined,
          position: "sticky",
          top: 0,
          zIndex: 100,
          boxShadow: scrolled
            ? "0 4px 20px rgba(0,0,0,0.15)"
            : (menuStyle === "minimal" ? "none" : "0 4px 12px rgba(0,0,0,0.05)"),
          borderBottom: menuStyle === "minimal" ? "1px solid rgba(0,0,0,0.1)" : undefined,
          transition: "box-shadow 0.3s ease",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}
          onClick={() => storeSlug && navigate(`/store/${storeSlug}`)}>
          {theme.logoUrl ? (
            <img src={theme.logoUrl} alt="Logo" style={{ height: 40, borderRadius: 6, objectFit: "contain", background: "rgba(255,255,255,0.9)", padding: "2px" }} />
          ) : (
            <span style={{ color: menuStyle === "minimal" ? "#1a1a1a" : (settings.footer.layoutTextColor || "#fff"), fontWeight: 800, fontSize: "clamp(1.1rem, 3.5vw, 1.5rem)", letterSpacing: "-0.5px" }}>{storeName}</span>
          )}
        </div>

        {/* Desktop nav links */}
        <div className="shell-nav-right" style={{ display: "flex", gap: "clamp(0.75rem, 2vw, 2rem)", alignItems: "center" }}>
          {settings.menu.links.map((link, i) => (
            <span
              key={i}
              className="shell-nav-link"
              style={{ color: navTextColor, fontSize: "1rem", fontWeight: 500, cursor: "pointer", transition: "opacity 0.2s", whiteSpace: "nowrap" }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.85")}
              onClick={() => handleNavClick(link)}
            >
              {link}
            </span>
          ))}

          {/* Search icon (desktop) */}
          <div className="shell-nav-link" style={{ position: "relative", display: "flex", alignItems: "center" }}>
            {searchOpen ? (
              <form onSubmit={handleSearch} style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search products..."
                  autoFocus
                  style={{
                    padding: "0.4rem 0.75rem",
                    borderRadius: 20,
                    border: `1px solid ${navTextColor}40`,
                    background: "rgba(255,255,255,0.15)",
                    color: navTextColor,
                    fontSize: "0.85rem",
                    outline: "none",
                    width: 160,
                    transition: "width 0.3s ease",
                  }}
                  onBlur={() => { if (!searchQuery) setSearchOpen(false); }}
                />
                <button type="button" onClick={() => { setSearchOpen(false); setSearchQuery(""); }} style={{ background: "none", border: "none", color: navTextColor, cursor: "pointer", fontSize: "1rem", padding: "0 4px" }}>
                  ✕
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                style={{ background: "none", border: "none", color: navTextColor, cursor: "pointer", padding: "4px", display: "flex", alignItems: "center", opacity: 0.85, transition: "opacity 0.2s" }}
                onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
                onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.85")}
                title="Search products"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
              </button>
            )}
          </div>

          {/* Cart icon */}
          <CartIcon color={navTextColor} darkBg={menuStyle !== "minimal"} />

          {/* Mobile hamburger */}
          <button
            type="button"
            className="shell-mobile-toggle"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            style={{
              display: "none",
              background: "none",
              border: "none",
              color: navTextColor,
              fontSize: "1.5rem",
              cursor: "pointer",
              padding: "4px",
              lineHeight: 1,
            }}
          >
            {mobileMenuOpen ? "\u2715" : "\u2630"}
          </button>
        </div>
      </nav>

      {/* ---- Mobile Menu Overlay ---- */}
      <div
        className="shell-mobile-backdrop"
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.5)",
          zIndex: 98,
          opacity: mobileMenuOpen ? 1 : 0,
          pointerEvents: mobileMenuOpen ? "auto" : "none",
          transition: "opacity 0.3s ease",
        }}
        onClick={() => setMobileMenuOpen(false)}
      />
      <div
        className="shell-mobile-menu"
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          width: "280px",
          maxWidth: "min(80vw, 320px)",
          height: "100vh",
          background: settings.footer.layoutBgColor || theme.primaryColor,
          zIndex: 99,
          transform: mobileMenuOpen ? "translateX(0)" : "translateX(100%)",
          transition: "transform 0.3s ease",
          display: "flex",
          flexDirection: "column",
          padding: "4rem 1.5rem 2rem",
          gap: "0.5rem",
          overflowY: "auto",
        }}
      >
        {/* Mobile search bar */}
        <form onSubmit={handleSearch} style={{ marginBottom: "1rem" }}>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search products..."
            style={{
              width: "100%",
              padding: "0.6rem 1rem",
              borderRadius: 20,
              border: `1px solid ${navTextColor}40`,
              background: "rgba(255,255,255,0.1)",
              color: navTextColor,
              fontSize: "0.9rem",
              outline: "none",
              boxSizing: "border-box",
            }}
          />
        </form>
        {settings.menu.links.map((link, i) => (
          <span
            key={i}
            style={{
              color: settings.footer.layoutTextColor || "#fff",
              fontSize: "1.1rem",
              fontWeight: 500,
              cursor: "pointer",
              padding: "0.75rem 0.5rem",
              borderRadius: 8,
              transition: "background 0.2s",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.1)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            onClick={() => handleNavClick(link)}
          >
            {link}
          </span>
        ))}
      </div>

      {/* ---- Main Content ---- */}
      {children}

      {/* ---- Footer ---- */}
      <footer
        style={{
          background: settings.footer.layoutBgColor,
          color: settings.footer.layoutTextColor,
          padding: "clamp(2rem, 6vw, 4rem) clamp(1rem, 4vw, 2rem)",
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
            {sellerPlanCode !== "pro" && (
              <div style={{ fontSize: "0.85rem", opacity: 0.6 }}>Powered by <a href="/" style={{ color: "inherit", textDecoration: "none", fontWeight: 700 }}>Zomieks</a></div>
            )}
          </div>
        ) : footerStyle === "centered" ? (
          <div style={{ textAlign: "center", width: "100%", maxWidth: "600px" }}>
            <div style={{ fontSize: "clamp(1.25rem, 4vw, 1.75rem)", fontWeight: 800, marginBottom: "0.75rem" }}>{storeName}</div>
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
              {sellerPlanCode !== "pro" && <> Powered by <a href="/" style={{ color: "inherit", textDecoration: "none", fontWeight: 700 }}>Zomieks</a></>}
            </div>
          </div>
        ) : (
          /* Classic / Columns footer */
          <>
            <div className="shell-footer-columns" style={{ display: "flex", gap: "clamp(2rem, 4vw, 4rem)", flexWrap: "wrap", justifyContent: "space-between", width: "100%", maxWidth: "1200px" }}>
              <div style={{ flex: 1, minWidth: "min(250px, 100%)" }}>
                <div style={{ fontSize: "clamp(1.25rem, 4vw, 1.75rem)", fontWeight: 800, color: settings.footer.layoutTextColor, marginBottom: "1rem" }}>{storeName}</div>
                <p style={{ fontSize: "1rem", lineHeight: 1.6, maxWidth: "350px", opacity: 0.8 }}>{footerTagline || "Quality custom apparel designed with passion."}</p>
                {/* Social media icons */}
                {settings.footer.socialMediaLinks && Object.values(settings.footer.socialMediaLinks).some(Boolean) && (
                  <div style={{ display: "flex", gap: "0.75rem", marginTop: "1.25rem" }}>
                    {(["instagram", "tiktok", "twitter", "facebook"] as const).map((platform) => {
                      const url = settings.footer.socialMediaLinks?.[platform];
                      if (!url) return null;
                      return (
                        <a key={platform} href={url} target="_blank" rel="noopener noreferrer"
                          style={{ color: settings.footer.layoutTextColor, opacity: 0.7, transition: "opacity 0.2s" }}
                          onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
                          onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.7")}
                        >
                          <SocialIcon type={platform} />
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="shell-footer-links" style={{ display: "flex", gap: "clamp(2rem, 4vw, 4rem)", flexWrap: "wrap" }}>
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
                {/* Custom footer columns */}
                {settings.footer.footerColumns?.map((col, ci) => (
                  <div key={ci}>
                    <h4 style={{ color: settings.footer.layoutTextColor, marginBottom: "1.25rem", fontWeight: 600, fontSize: "1.1rem" }}>{col.title}</h4>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", fontSize: "0.95rem", opacity: 0.8 }}>
                      {col.links.map((link, li) => (
                        <a key={li} href={link.url} style={{ color: "inherit", textDecoration: "none" }}>{link.label}</a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Newsletter signup */}
            {settings.footer.newsletterEnabled && (
              <div style={{ width: "100%", maxWidth: "1200px", padding: "1.5rem 0", borderTop: "1px solid currentColor", opacity: 0.9 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem" }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "1.1rem", marginBottom: "0.25rem" }}>Stay in the loop</div>
                    <div style={{ fontSize: "0.85rem", opacity: 0.7 }}>Subscribe for new drops and exclusive offers.</div>
                  </div>
                  {newsletterSubmitted ? (
                    <div style={{ fontSize: "0.9rem", fontWeight: 600, color: theme.primaryColor }}>Thanks for subscribing!</div>
                  ) : (
                    <form
                      onSubmit={(e) => { e.preventDefault(); if (newsletterEmail.trim()) setNewsletterSubmitted(true); }}
                      style={{ display: "flex", gap: "0.5rem" }}
                    >
                      <input
                        type="email"
                        value={newsletterEmail}
                        onChange={(e) => setNewsletterEmail(e.target.value)}
                        placeholder="Your email"
                        required
                        style={{
                          padding: "0.6rem 1rem",
                          borderRadius: 8,
                          border: `1px solid ${settings.footer.layoutTextColor}30`,
                          background: "rgba(255,255,255,0.1)",
                          color: settings.footer.layoutTextColor,
                          fontSize: "0.85rem",
                          outline: "none",
                          minWidth: "min(200px, 50vw)",
                        }}
                      />
                      <button type="submit" style={{
                        padding: "0.6rem 1.25rem",
                        borderRadius: 8,
                        border: "none",
                        background: theme.primaryColor,
                        color: "#fff",
                        fontWeight: 600,
                        fontSize: "0.85rem",
                        cursor: "pointer",
                      }}>
                        Subscribe
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )}

            <div style={{ width: "100%", maxWidth: "1200px", borderTop: "1px solid currentColor", opacity: 0.8, paddingTop: "2rem", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
              <div style={{ fontSize: "0.9rem", opacity: 0.7 }}>
                &copy; {new Date().getFullYear()} {storeName}. All rights reserved.
              </div>
              {sellerPlanCode !== "pro" && (
                <div style={{ fontSize: "0.85rem", opacity: 0.6, fontWeight: 500 }}>
                  Powered by <a href="/" style={{ color: "inherit", textDecoration: "none", fontWeight: 700, opacity: 1 }}>Zomieks</a>
                </div>
              )}
            </div>
          </>
        )}
      </footer>

      {/* Mobile responsive styles */}
      <style>{`
        @media (max-width: 768px) {
          .shell-nav-link { display: none !important; }
          .shell-mobile-toggle { display: flex !important; }
          .shell-nav-right { gap: 0.75rem !important; }
          .shell-footer-columns { flex-direction: column; gap: 2rem !important; }
          .shell-footer-links { gap: 1.5rem !important; }
        }
        @media (max-width: 480px) {
          .shell-footer-columns { gap: 1.5rem !important; }
          .shell-footer-links { flex-direction: column; gap: 1.25rem !important; }
        }
      `}</style>
    </div>
  );
}
