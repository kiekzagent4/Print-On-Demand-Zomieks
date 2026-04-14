import { useMemo, useState } from "react";
import { CompetitionModal } from "../components/CompetitionModal";
import {
  NavbarSection,
  HeroSection,
  SocialProofSection,
  FeaturesSection,
  DesignDemoSection,
  HowItWorksSection,
  TestimonialsSection,
  CreatorShowcaseSection,
  PricingSection,
  // PrintPartnerSection, // [PARTNER FEATURE HIDDEN]
  FaqSection,
  CtaSection,
  FooterSection,
  LuluEasterEgg,
} from "./landing";

/* ================================================================== */
/*  LANDING PAGE                                                       */
/* ================================================================== */
export function LandingPage() {
  const [showLuluEgg, setShowLuluEgg] = useState(false);

  const globalStyles = useMemo(() => `
    @keyframes gradientShift {
      0%, 100% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.4; }
    }
    @media (max-width: 900px) {
      section [style*="grid-template-columns: repeat(4"] {
        grid-template-columns: repeat(2, 1fr) !important;
      }
    }
    @media (max-width: 640px) {
      section [style*="grid-template-columns: repeat(4"] {
        grid-template-columns: 1fr !important;
      }
      footer > div > div:first-child {
        grid-template-columns: 1fr !important;
      }
    }
    @keyframes marquee {
      0% { transform: translateX(0); }
      100% { transform: translateX(-50%); }
    }
    @keyframes luluHeartBeat {
      0%, 100% { transform: scale(1); }
      14% { transform: scale(1.3); }
      28% { transform: scale(1); }
      42% { transform: scale(1.2); }
      70% { transform: scale(1); }
    }
    @keyframes luluFloat {
      0% { transform: translateY(0) rotate(0deg); opacity: 1; }
      100% { transform: translateY(-120px) rotate(25deg); opacity: 0; }
    }
    @keyframes luluFloat2 {
      0% { transform: translateY(0) rotate(0deg); opacity: 1; }
      100% { transform: translateY(-100px) rotate(-20deg); opacity: 0; }
    }
    @keyframes luluFloat3 {
      0% { transform: translateY(0) rotate(0deg); opacity: 1; }
      100% { transform: translateY(-140px) rotate(15deg); opacity: 0; }
    }
    @keyframes luluSparkle {
      0%, 100% { opacity: 0; transform: scale(0); }
      50% { opacity: 1; transform: scale(1); }
    }
    @keyframes luluHeartHover {
      0%, 100% { color: #ef4444; text-shadow: 0 0 6px rgba(239,68,68,0.5); }
      50% { color: #f97316; text-shadow: 0 0 12px rgba(249,115,22,0.8); }
    }
    .lulu-heart {
      cursor: pointer;
      display: inline-block;
      transition: transform 0.15s;
      animation: luluHeartHover 2s ease-in-out infinite;
    }
    .lulu-heart:hover {
      transform: scale(1.4);
    }
    .lulu-heart:active {
      transform: scale(0.9);
    }

    /* ------------------------------------------------------------ */
    /*  LANDING PAGE — Mobile Responsive                             */
    /* ------------------------------------------------------------ */

    /* Navbar — desktop defaults */
    .landing-nav-links { display: flex; }
    .landing-nav-actions { display: flex; }
    .landing-mobile-menu-btn { display: none; }

    /* Navbar — show hamburger, hide desktop links on mobile */
    @media (max-width: 768px) {
      .landing-nav-links { display: none !important; }
      .landing-nav-actions { display: none !important; }
      .landing-mobile-menu-btn { display: flex !important; }
      .landing-mobile-menu { display: flex !important; }
    }

    /* Footer grid stacking */
    @media (max-width: 768px) {
      .landing-footer-grid {
        grid-template-columns: 1fr 1fr !important;
        gap: 2rem !important;
      }
    }
    @media (max-width: 480px) {
      .landing-footer-grid {
        grid-template-columns: 1fr !important;
        gap: 1.5rem !important;
      }
    }

    /* General mobile adjustments for all landing sections */
    @media (max-width: 768px) {
      /* Reduce section padding */
      #features, #pricing {
        padding: 3rem 1rem !important;
      }
      #how-it-works section {
        padding: 3rem 1rem !important;
        min-height: auto !important;
      }

      /* Stats bar: reduce gap */
      .landing-stats-bar {
        gap: 2rem !important;
      }

      /* CTA section: reduce padding */
      .landing-cta-inner {
        padding: 3rem 1.5rem !important;
      }
    }

    @media (max-width: 480px) {
      .landing-stats-bar {
        gap: 1.25rem !important;
        flex-direction: column !important;
      }
    }

    /* ------------------------------------------------------------ */
    /*  Hero — mobile responsive (3-step grid + profit example)      */
    /* ------------------------------------------------------------ */
    @media (max-width: 768px) {
      .landing-hero {
        padding: 4.5rem 1.25rem 2.5rem !important;
        min-height: auto !important;
      }
      .landing-hero-steps {
        grid-template-columns: 1fr !important;
        gap: 0.75rem !important;
        margin-bottom: 2rem !important;
      }
      .landing-hero-profit {
        padding: 0.85rem 1rem !important;
        gap: 0.35rem !important;
      }
      .landing-hero-cta-primary {
        width: 100% !important;
        justify-content: center !important;
      }
    }

    /* On very narrow screens, stack the profit example vertically so the
       maths stays readable. */
    @media (max-width: 520px) {
      .landing-hero-profit {
        flex-direction: column !important;
      }
      .landing-hero-profit > [aria-hidden] {
        display: none !important;
      }
    }

    /* ------------------------------------------------------------ */
    /*  Social proof — mobile responsive (stat tiles + quote cards)  */
    /* ------------------------------------------------------------ */
    @media (max-width: 768px) {
      .landing-proof-stats {
        grid-template-columns: 1fr !important;
        gap: 1.25rem !important;
        padding: 1.5rem 1rem !important;
      }
      .landing-proof-quotes {
        grid-template-columns: 1fr !important;
        gap: 1rem !important;
      }
    }
  `, []);

  return (
    <div style={{ backgroundColor: "#ffffff", minHeight: "100vh", fontFamily: "'Inter', system-ui, -apple-system, sans-serif", overflowX: "hidden" }}>

      {/* Competition popup modal */}
      <CompetitionModal />

      <NavbarSection />
      <HeroSection />
      <SocialProofSection />
      <FeaturesSection />
      <DesignDemoSection />
      <HowItWorksSection />
      <TestimonialsSection />
      <CreatorShowcaseSection />
      <PricingSection />
      {/* [PARTNER FEATURE HIDDEN] <PrintPartnerSection /> */}
      <FaqSection />
      <CtaSection />
      <FooterSection onShowLuluEgg={() => setShowLuluEgg(true)} />

      {/* Global animations keyframes — memoized to avoid re-creating */}
      <style>{globalStyles}</style>

      <LuluEasterEgg show={showLuluEgg} onClose={() => setShowLuluEgg(false)} />
    </div>
  );
}
