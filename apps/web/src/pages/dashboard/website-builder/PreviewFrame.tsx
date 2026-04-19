import { useMemo } from "react";
import { motion } from "framer-motion";
import type { ThemeData, SectionSettings, ViewportSize, PaidThemeConfig } from "./types";
import { BG_PATTERNS, TEMPLATES } from "./constants";
import { PreviewProductCard } from "./PreviewProductCard";
import {
  CountdownTimer,
  MarqueeTicker,
  SeasonalParticles,
  ConversionBar,
  ScrollAnimationWrapper,
  ParallaxHero,
  FeaturedSpotlight,
  SocialProofToast,
} from "../../../components/premium-elements";

function previewHasFeature(templateId: string, feature: string): boolean {
  const tmpl = TEMPLATES.find((t) => t.id === templateId);
  return (tmpl?.features || []).includes(feature);
}

export interface PreviewProduct {
  id: string;
  name: string;
  price: number;
  imageUrl?: string | null;
  tshirtColor?: string;
  sellableColors?: string[];
  isNew?: boolean;
}

interface PreviewFrameProps {
  theme: ThemeData;
  sections: SectionSettings;
  viewport: ViewportSize;
  planCode: string;
  paidThemeConfig?: PaidThemeConfig;
  /** Real seller products to display in preview. Falls back to placeholders when empty. */
  sellerProducts?: PreviewProduct[];
}

export function PreviewFrame({ theme, sections, viewport, planCode, paidThemeConfig, sellerProducts }: PreviewFrameProps) {
  const config = paidThemeConfig || {};
  // Defensive: ensure sub-objects always exist to prevent runtime crashes
  const banner = sections.banner || { heading: "Welcome!", imageUrl: null };
  const footer = sections.footer || { trackOrderEnabled: true, socialLinks: [] };
  const menu = sections.menu || { title: "My Store", links: ["Home", "Products", "Track Order"] };
  const products = sections.products || { layout: "grid", showReviews: false };
  const menuLinks = Array.isArray(menu.links) ? menu.links : ["Home", "Products", "Track Order"];
  const footerBgColor = footer.layoutBgColor || "#111827";
  const footerTextColor = footer.layoutTextColor || "#ffffff";

  const heroBg = useMemo(() => {
    const heroType = banner.heroType || "banner";
    if (heroType === "gradient" || heroType === "video") {
      return theme.gradientEnabled
        ? `linear-gradient(135deg, ${theme.primaryColor}, ${theme.secondaryColor})`
        : theme.primaryColor;
    }
    return banner.imageUrl
      ? `url(${banner.imageUrl}) center/cover`
      : theme.gradientEnabled
        ? `linear-gradient(135deg, ${theme.primaryColor}, ${theme.secondaryColor})`
        : theme.primaryColor;
  }, [banner.imageUrl, banner.heroType, theme.gradientEnabled, theme.primaryColor, theme.secondaryColor]);

  const patternCss = useMemo(
    () => BG_PATTERNS.find((p) => p.id === theme.backgroundPattern)?.css || "none",
    [theme.backgroundPattern],
  );
  const viewportWidth = useMemo(
    () => viewport === "desktop" ? "100%" : viewport === "tablet" ? "768px" : "375px",
    [viewport],
  );

  // Extra per-template feature flags for the outer frame (mirror the live
  // storefront's treatment of animated-bg themes).
  const hasAnimatedBg = previewHasFeature(theme.templateId, "animated-bg");
  const hasDropCaps = previewHasFeature(theme.templateId, "drop-caps");

  return (
    <motion.div
      className="wb-preview__frame"
      style={{
        maxWidth: viewportWidth,
        fontFamily: theme.fontFamily,
        // animated-bg themes use a drifting gradient as the overall backdrop.
        backgroundImage: hasAnimatedBg
          ? `linear-gradient(135deg, ${theme.primaryColor}20, ${theme.secondaryColor}20, ${theme.primaryColor}20)`
          : patternCss !== "none" ? patternCss : undefined,
        backgroundSize: hasAnimatedBg
          ? "300% 300%"
          : theme.backgroundPattern === "dots" ? "12px 12px" : theme.backgroundPattern === "grid" ? "20px 20px" : undefined,
        animation: hasAnimatedBg ? "wb-preview-bg-shift 15s ease infinite" : undefined,
        minHeight: '80vh',
        boxShadow: 'var(--shadow-lg)',
        border: '1px solid var(--color-border)',
        borderRadius: '16px',
        backgroundColor: '#ffffff',
        marginBottom: '4rem',
        overflow: 'hidden',
        flexShrink: 0
      }}
    >
      {/* Announcement Bar Preview */}
      {sections.announcement?.enabled && sections.announcement?.text && (
        <div style={{ background: theme.primaryColor, color: '#fff', padding: '0.35rem 1rem', fontSize: '0.7rem', fontWeight: 500, textAlign: 'center' }}>
          {sections.announcement.text}
        </div>
      )}

      {/* Premium: Conversion Bar */}
      {previewHasFeature(theme.templateId, "conversion-bar") && config.conversionBarEnabled && (
        <ConversionBar text={config.conversionBarText || "Limited time offer!"} countdownEndDate={config.countdownEndDate} primaryColor={theme.primaryColor} />
      )}

      {/* Premium: Particles */}
      {previewHasFeature(theme.templateId, "particles") && config.particleType && (
        <SeasonalParticles type={config.particleType as "snow" | "confetti" | "leaves"} density={config.particleDensity} />
      )}

      {/* Premium: Social Proof Toast — mirrors the live storefront render */}
      {previewHasFeature(theme.templateId, "social-toast") && (
        <SocialProofToast
          enabled={config.socialProofEnabled !== false}
          interval={config.socialProofInterval || 8000}
          primaryColor={theme.primaryColor}
          productNames={(sellerProducts || []).map((p) => p.name)}
        />
      )}

      {/* Nav */}
      <nav className="wb-preview__nav" style={{
        background: theme.menuStyle === 'transparent' ? 'rgba(0,0,0,0.2)' : theme.menuStyle === 'minimal' ? 'transparent' : (footerBgColor || theme.primaryColor),
        backdropFilter: theme.menuStyle === 'transparent' ? 'blur(12px)' : undefined,
        padding: theme.menuStyle === 'centered' ? '1rem 2rem 0.5rem' : '1rem 2rem',
        display: 'flex',
        flexDirection: theme.menuStyle === 'centered' ? 'column' : 'row',
        alignItems: 'center',
        justifyContent: theme.menuStyle === 'centered' ? 'center' : 'space-between',
        gap: theme.menuStyle === 'centered' ? '0.5rem' : undefined,
        boxShadow: theme.menuStyle === 'minimal' ? 'none' : '0 4px 12px rgba(0,0,0,0.05)',
        borderBottom: theme.menuStyle === 'minimal' ? `1px solid rgba(0,0,0,0.1)` : undefined,
      }}>
        <div className="wb-preview__nav-logo" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {theme.logoUrl ? <img src={theme.logoUrl} alt="Logo" style={{ height: 36, borderRadius: 6, objectFit: 'contain', background: 'rgba(255,255,255,0.9)', padding: '2px' }} /> : <span style={{ color: theme.menuStyle === 'minimal' ? '#1a1a1a' : (footerTextColor || "#fff"), fontWeight: 800, fontSize: '1.25rem', letterSpacing: '-0.5px' }}>{theme.storeName || "My Store"}</span>}
        </div>
        <div className="wb-preview__nav-links" style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
          {menuLinks.map((link) => <span key={link} style={{ color: theme.menuStyle === 'minimal' ? '#374151' : (footerTextColor || "rgba(255,255,255,0.9)"), fontSize: "0.9rem", fontWeight: 500, cursor: 'pointer', transition: 'color 0.2s' }}>{link}</span>)}
        </div>
      </nav>

      {/* Hero */}
      {previewHasFeature(theme.templateId, "parallax") && banner.imageUrl && (
        // Mirrors the live storefront ParallaxHero — a fixed-position
        // background that shifts with scroll. Rendered behind the hero
        // content card so the hero copy stays legible.
        <ParallaxHero imageUrl={banner.imageUrl} speed={0.4}>
          <div style={{ height: 0 }} />
        </ParallaxHero>
      )}
      <div className="wb-preview__hero" style={{
          background: (banner.heroType === 'video' && banner.videoUrl) ? theme.primaryColor : heroBg,
          padding: viewport === 'mobile' ? '3rem 1rem' : '5rem 2rem',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          position: 'relative',
          overflow: 'hidden'
      }}>
        {/* Video background for preview */}
        {banner.heroType === 'video' && banner.videoUrl && (() => {
          const url = banner.videoUrl;
          const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]+)/);
          if (ytMatch) {
            return <iframe src={`https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1&mute=1&loop=1&playlist=${ytMatch[1]}&controls=0&showinfo=0`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: 0, border: 'none', pointerEvents: 'none' }} allow="autoplay; encrypted-media" title="Hero video" />;
          }
          return <video src={url} autoPlay muted loop playsInline style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: 0 }} />;
        })()}
        {theme.bannerOverlay > 0 && <div style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${theme.bannerOverlay})`, zIndex: 0 }} />}
        <div className="wb-preview__hero-content" style={{ position: 'relative', zIndex: 1, maxWidth: '800px' }}>
          {(banner.showHeading !== false) && (
            <motion.h2
              initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
              // drop-caps themes enlarge the first glyph, Editorial-style.
              className={hasDropCaps ? "wb-preview__hero-heading wb-preview__drop-caps" : "wb-preview__hero-heading"}
              style={{ color: "#fff", textShadow: "0 4px 12px rgba(0,0,0,0.15)", fontSize: viewport === 'mobile' ? '2rem' : '3.5rem', margin: 0, fontWeight: 800, lineHeight: 1.1 }}
            >
              {banner.heading || "Welcome!"}
            </motion.h2>
          )}
          {(banner.showSubtitle !== false) && theme.heroSubtitle && <motion.p initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.15 }} style={{ color: "rgba(255,255,255,0.9)", fontSize: viewport === 'mobile' ? '1rem' : '1.25rem', margin: "1.25rem 0 0", fontWeight: 400, maxWidth: '600px', marginLeft: 'auto', marginRight: 'auto' }}>{theme.heroSubtitle}</motion.p>}
          {(banner.showCta !== false) && theme.heroCtaText && (
            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <motion.button
                initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.3 }}
                whileHover={{ scale: 1.05 }}
                type="button"
                style={{ background: "#fff", color: theme.primaryColor, padding: "0.75rem 2rem", borderRadius: 30, fontWeight: 700, fontSize: "1.1rem", marginTop: "2rem", cursor: "pointer", border: 'none', boxShadow: '0 8px 24px rgba(0,0,0,0.15)' }}
              >
                {theme.heroCtaText}
              </motion.button>
            </div>
          )}
        </div>
      </div>

      {/* Premium: Countdown Timer */}
      {previewHasFeature(theme.templateId, "countdown") && config.countdownEnabled && config.countdownEndDate && (
        <CountdownTimer endDate={config.countdownEndDate} label={config.countdownLabel} primaryColor={theme.primaryColor} secondaryColor={theme.secondaryColor} />
      )}

      {/* Premium: Marquee Ticker */}
      {previewHasFeature(theme.templateId, "marquee") && config.marqueeText && (
        <MarqueeTicker text={config.marqueeText} speed={config.marqueeSpeed} bgColor={theme.primaryColor} textColor="#fff" />
      )}

      {/* Products */}
      <div className="wb-preview__products" style={{ padding: viewport === 'mobile' ? '2rem 1rem' : '4rem 2rem', background: '#f8f9fa' }}>
        <h3 style={{ textAlign: "center", marginBottom: "2.5rem", color: '#1a1a1a', fontSize: '2rem', fontWeight: 800 }}>{theme.productsTitle || "Featured Collection"}</h3>
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "1.25rem", maxWidth: "1200px", margin: "0 auto 1.25rem" }}>
          <select
            disabled
            style={{
              padding: "6px 14px", borderRadius: 8,
              border: `1px solid ${theme.primaryColor}40`,
              background: "#fff", color: "#1a1a1a",
              fontSize: "0.8rem", fontWeight: 500,
              cursor: "default", opacity: 0.85,
            }}
          >
            <option>Newest</option>
          </select>
        </div>
        <div style={{
          display: products.layout === "list" ? "flex" : "grid",
          gridTemplateColumns: products.layout === "list" ? '1fr' : (viewport === 'mobile' ? "1fr 1fr" : "repeat(auto-fill, minmax(240px, 320px))"),
          justifyContent: "center",
          flexDirection: "column",
          gap: "2rem",
          maxWidth: '1200px',
          margin: '0 auto'
        }}>
          {(sellerProducts && sellerProducts.length > 0
            ? sellerProducts.slice(0, 8)
            : [1, 2, 3, 4] as const
          ).map((item, i) => {
            const useAnim = previewHasFeature(theme.templateId, "scroll-animations");
            // Feature flags threaded to the card so preview matches the live
            // storefront — glass cards, hover-invert, hover-zoom, magazine
            // first-card grid-span.
            const glass = previewHasFeature(theme.templateId, "glass-cards");
            const hoverInvert = previewHasFeature(theme.templateId, "hover-invert");
            const hoverZoom = previewHasFeature(theme.templateId, "hover-zoom");
            const magazineFirst = previewHasFeature(theme.templateId, "magazine-layout") && i === 0;
            const isReal = typeof item === "object";
            const card = isReal ? (
              <PreviewProductCard
                key={(item as PreviewProduct).id}
                n={i + 1} i={i}
                cardStyle={theme.cardStyle} cardShadow={theme.cardShadow} primaryColor={theme.primaryColor}
                realProduct={item as PreviewProduct}
                glass={glass} hoverInvert={hoverInvert} hoverZoom={hoverZoom} magazineFirst={magazineFirst}
              />
            ) : (
              <PreviewProductCard key={item as number} n={item as number} i={i} cardStyle={theme.cardStyle} cardShadow={theme.cardShadow} primaryColor={theme.primaryColor} glass={glass} hoverInvert={hoverInvert} hoverZoom={hoverZoom} magazineFirst={magazineFirst} />
            );
            return useAnim ? (
              <ScrollAnimationWrapper key={isReal ? (item as PreviewProduct).id : (item as number)} animation={(config.animationStyle || "fadeUp") as "fadeUp" | "scaleIn" | "slideIn"} delay={i * 0.1}>{card}</ScrollAnimationWrapper>
            ) : card;
          })}
        </div>
      </div>

      {/* Footer */}
      <div className="wb-preview__footer" style={{ background: footerBgColor, color: footerTextColor, padding: '3rem 2rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2rem' }}>
        {theme.footerStyle === 'minimal' ? (
          <div style={{ width: '100%', maxWidth: '1200px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ fontSize: "0.85rem", opacity: 0.8 }}>&copy; {new Date().getFullYear()} {theme.storeName || "My Store"}</div>
            <div style={{ display: 'flex', gap: '1.5rem', fontSize: '0.85rem' }}>
              {menuLinks.map((l) => <span key={l} style={{ cursor: 'pointer', opacity: 0.8 }}>{l}</span>)}
            </div>
            {planCode !== "pro" && <div style={{ fontSize: "0.8rem", opacity: 0.5 }}>Powered by <span style={{ color: footerTextColor }}>Zomieks</span></div>}
          </div>
        ) : theme.footerStyle === 'centered' ? (
          <div style={{ textAlign: 'center', width: '100%', maxWidth: '600px' }}>
            <div style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: '0.75rem' }}>{theme.storeName || "My Store"}</div>
            {theme.footerTagline && <p style={{ fontSize: '0.9rem', opacity: 0.8, marginBottom: '1.5rem' }}>{theme.footerTagline}</p>}
            <div style={{ display: 'flex', gap: '2rem', justifyContent: 'center', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
              {menuLinks.map((l) => <span key={l} style={{ cursor: 'pointer', opacity: 0.8 }}>{l}</span>)}
            </div>
            <div style={{ borderTop: '1px solid currentColor', opacity: 0.3, marginBottom: '1rem' }} />
            <div style={{ fontSize: "0.85rem", opacity: 0.6 }}>&copy; {new Date().getFullYear()} {theme.storeName || "My Store"}.{planCode !== "pro" && " Powered by Zomieks"}</div>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', flexDirection: viewport === 'mobile' ? 'column' : 'row', gap: '2rem', justifyContent: 'space-between', width: '100%', maxWidth: '1200px' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: "1.5rem", fontWeight: 800, color: footerTextColor, marginBottom: '1rem' }}>{theme.storeName || "My Store"}</div>
                <p style={{ fontSize: '0.9rem', lineHeight: 1.6, maxWidth: '300px' }}>{theme.footerTagline || "Quality custom apparel designed with passion."}</p>
              </div>

              <div style={{ display: 'flex', gap: '3rem' }}>
                <div>
                  <h4 style={{ color: footerTextColor, marginBottom: '1rem', fontWeight: 600 }}>Shop</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.9rem' }}>
                    {menuLinks.map((l) => <span key={l} style={{ cursor: 'pointer' }}>{l}</span>)}
                  </div>
                </div>
                <div>
                  <h4 style={{ color: footerTextColor, marginBottom: '1rem', fontWeight: 600 }}>Support</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.9rem' }}>
                    <span style={{ cursor: 'pointer' }}>Track Order</span>
                    <span style={{ cursor: 'pointer' }}>Contact Us</span>
                    <span style={{ cursor: 'pointer' }}>FAQ</span>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ width: '100%', maxWidth: '1200px', borderTop: '1px solid currentColor', opacity: 0.8, paddingTop: '2rem', display: 'flex', flexDirection: viewport === 'mobile' ? 'column' : 'row', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <div style={{ fontSize: "0.85rem", opacity: 0.8 }}>&copy; {new Date().getFullYear()} {theme.storeName || "My Store"}. All rights reserved.</div>
              {planCode !== "pro" && <div style={{ fontSize: "0.8rem", opacity: 0.5, fontWeight: 500 }}>Powered by <span style={{ color: '#fff' }}>Zomieks</span></div>}
            </div>
          </>
        )}
      </div>
      {/* Per-template CSS — mirrors the keyframe + drop-caps that the live
          storefront emits via inline <style> tags, so the builder preview
          actually shows the effect the seller is about to publish. */}
      <style>{`
        @keyframes wb-preview-bg-shift {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        .wb-preview__drop-caps::first-letter {
          float: left;
          font-size: 3em;
          line-height: 1;
          padding: 4px 10px 0 0;
          font-weight: 900;
        }
      `}</style>
    </motion.div>
  );
}
