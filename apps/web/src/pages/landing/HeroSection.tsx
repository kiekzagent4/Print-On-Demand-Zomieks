import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { fadeUp, stagger, HERO_STEPS, HERO_PROFIT_EXAMPLE } from "./shared";
import { tokens, brandGradient } from "../../styles/tokens";

/* ------------------------------------------------------------------ */
/*  HeroSection                                                        */
/*  Optimised for cold TikTok traffic. One promise, one CTA.           */
/*  - Headline names the outcome ("clothing brand"), not the process.  */
/*  - Three trust pills + inline 3-step explainer keep the model       */
/*    legible without scrolling.                                       */
/*  - A worked profit example anchors the "you keep the profit" claim. */
/* ------------------------------------------------------------------ */
export function HeroSection() {
  return (
    <section
      className="landing-hero"
      style={{
        position: "relative",
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "8rem 1.25rem 4rem",
        overflow: "hidden",
        background:
          "radial-gradient(ellipse 80% 60% at 50% -20%, rgba(124,58,237,0.12) 0%, transparent 70%)",
      }}
    >
      {/* Soft mesh gradient backdrop */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background:
            "radial-gradient(ellipse at 20% 50%, rgba(123,44,191,0.06) 0%, transparent 50%), radial-gradient(ellipse at 80% 20%, rgba(99,102,241,0.05) 0%, transparent 50%), radial-gradient(ellipse at 40% 80%, rgba(249,112,102,0.04) 0%, transparent 50%)",
        }}
      />
      {/* Floating accent orbs (kept subtle so they don't compete with copy) */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, y: [0, -15, 0] }}
        transition={{ opacity: { duration: 1.5 }, y: { duration: 6, repeat: Infinity, ease: "easeInOut" } }}
        style={{
          position: "absolute",
          top: "10%",
          left: "8%",
          width: 300,
          height: 300,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(124,58,237,0.1), transparent 70%)",
          filter: "blur(40px)",
          pointerEvents: "none",
        }}
      />
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, y: [0, 12, 0] }}
        transition={{ opacity: { duration: 1.5, delay: 0.3 }, y: { duration: 8, repeat: Infinity, ease: "easeInOut", delay: 1 } }}
        style={{
          position: "absolute",
          bottom: "15%",
          right: "5%",
          width: 400,
          height: 400,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(236,72,153,0.07), transparent 70%)",
          filter: "blur(50px)",
          pointerEvents: "none",
        }}
      />

      <motion.div
        initial="hidden"
        animate="visible"
        variants={stagger}
        style={{ position: "relative", zIndex: 10, maxWidth: 980, width: "100%" }}
      >
        {/* ────────── Eyebrow badge: removes "is this for me?" friction ────────── */}
        <motion.div
          variants={fadeUp}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.5rem",
            background: "linear-gradient(135deg,rgba(22,163,74,0.1),rgba(34,197,94,0.1))",
            border: "1px solid rgba(22,163,74,0.2)",
            borderRadius: 50,
            padding: "0.4rem 1.25rem",
            marginBottom: "1.75rem",
            fontSize: "0.85rem",
            fontWeight: 600,
            color: tokens.colors.success,
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: tokens.colors.success,
              animation: "pulse 2s infinite",
            }}
          />
          100% free to start — no card required
        </motion.div>

        {/* ────────── Headline: outcome-driven, names the audience ────────── */}
        <motion.h1
          variants={fadeUp}
          style={{
            fontSize: "clamp(2.6rem, 6vw, 5rem)",
            fontWeight: 800,
            lineHeight: 1.05,
            color: tokens.colors.textPrimary,
            marginBottom: "1.25rem",
            letterSpacing: "-0.03em",
          }}
        >
          Start your{" "}
          <span
            style={{
              background: "linear-gradient(135deg,#7c3aed,#ec4899,#f59e0b)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundSize: "200% 200%",
              animation: "gradientShift 4s ease infinite",
            }}
          >
            clothing brand
          </span>
          . Free.
        </motion.h1>

        {/* ────────── Subhead: the offer in one breath ────────── */}
        <motion.p
          variants={fadeUp}
          style={{
            fontSize: "clamp(1.05rem, 2vw, 1.3rem)",
            color: tokens.colors.textSecondary,
            maxWidth: 640,
            margin: "0 auto 1.5rem",
            lineHeight: 1.55,
            fontWeight: 400,
          }}
        >
          Design a t-shirt today, share the link tonight. <strong style={{ color: tokens.colors.textPrimary }}>We print and ship every order — you keep the profit.</strong>
        </motion.p>

        {/* ────────── Trust strip: the three things that kill objections ────────── */}
        <motion.div
          variants={fadeUp}
          className="landing-hero-trust"
          style={{
            display: "flex",
            justifyContent: "center",
            gap: "0.6rem",
            flexWrap: "wrap",
            marginBottom: "2rem",
          }}
        >
          {[
            { icon: "📦", label: "No stock" },
            { icon: "🚚", label: "We print & ship" },
            { icon: "💰", label: "You keep the profit" },
          ].map((b) => (
            <span
              key={b.label}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.4rem",
                padding: "0.4rem 0.9rem",
                borderRadius: 999,
                background: "#fff",
                border: "1px solid rgba(15,23,42,0.08)",
                boxShadow: "0 2px 8px rgba(15,23,42,0.04)",
                fontSize: "0.85rem",
                fontWeight: 600,
                color: tokens.colors.textPrimary,
                whiteSpace: "nowrap",
              }}
            >
              <span aria-hidden style={{ fontSize: "0.95rem" }}>{b.icon}</span>
              {b.label}
            </span>
          ))}
        </motion.div>

        {/* ────────── Primary CTA: high-intent, names the outcome ────────── */}
        <motion.div
          variants={fadeUp}
          style={{
            display: "flex",
            gap: "0.85rem",
            justifyContent: "center",
            flexWrap: "wrap",
            marginBottom: "0.85rem",
          }}
        >
          <Link
            to="/register"
            className="landing-hero-cta-primary"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.6rem",
              padding: "1.05rem 2.4rem",
              background: brandGradient,
              color: "#fff",
              borderRadius: 14,
              textDecoration: "none",
              fontWeight: 700,
              fontSize: "1.1rem",
              boxShadow: "0 10px 32px rgba(124,58,237,0.38)",
              transition: "transform 0.2s, box-shadow 0.2s",
            }}
          >
            Start your brand free
            <span aria-hidden style={{ fontSize: "1.2rem" }}>→</span>
          </Link>
          <a
            href="#how-it-works"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.5rem",
              padding: "1.05rem 1.6rem",
              background: "rgba(15,23,42,0.04)",
              color: tokens.colors.textPrimary,
              borderRadius: 14,
              textDecoration: "none",
              fontWeight: 600,
              fontSize: "1rem",
              border: "1px solid rgba(15,23,42,0.1)",
              transition: "background 0.2s",
            }}
          >
            See how it works
          </a>
        </motion.div>

        {/* ────────── Sub-CTA reassurance line ────────── */}
        <motion.p
          variants={fadeUp}
          style={{
            fontSize: "0.85rem",
            color: tokens.colors.textMuted,
            marginBottom: "3rem",
            fontWeight: 500,
          }}
        >
          Takes 60 seconds · No card · Pays out in ZAR
        </motion.p>

        {/* ────────── 3-step inline explainer ────────── */}
        <motion.div
          variants={fadeUp}
          className="landing-hero-steps"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0,1fr))",
            gap: "1rem",
            maxWidth: 880,
            margin: "0 auto 2.5rem",
            textAlign: "left",
          }}
        >
          {HERO_STEPS.map((step) => (
            <div
              key={step.n}
              style={{
                background: "#fff",
                borderRadius: 16,
                padding: "1.25rem 1.25rem",
                border: "1px solid rgba(15,23,42,0.06)",
                boxShadow: "0 6px 20px rgba(15,23,42,0.04)",
                display: "flex",
                flexDirection: "column",
                gap: "0.4rem",
              }}
            >
              <div
                aria-hidden
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  background: step.accent,
                  color: "#fff",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 800,
                  fontSize: "0.95rem",
                  marginBottom: "0.25rem",
                }}
              >
                {step.n}
              </div>
              <div style={{ fontWeight: 700, color: tokens.colors.textPrimary, fontSize: "1rem" }}>
                {step.title}
              </div>
              <div style={{ color: tokens.colors.textMuted, fontSize: "0.9rem", lineHeight: 1.5 }}>
                {step.body}
              </div>
            </div>
          ))}
        </motion.div>

        {/* ────────── Profit example: anchors the "you keep the profit" claim ────────── */}
        <motion.div
          variants={fadeUp}
          className="landing-hero-profit"
          style={{
            display: "inline-flex",
            alignItems: "stretch",
            gap: 0,
            background: "linear-gradient(135deg,#0f172a,#1e293b)",
            color: "#fff",
            borderRadius: 18,
            padding: "1rem 1.5rem",
            border: "1px solid rgba(255,255,255,0.08)",
            boxShadow: "0 18px 50px rgba(15,23,42,0.25)",
            maxWidth: "100%",
            flexWrap: "wrap",
            justifyContent: "center",
            textAlign: "left",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "0.15rem", padding: "0.25rem 1.1rem" }}>
            <span style={{ fontSize: "0.7rem", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>
              You sell
            </span>
            <span style={{ fontSize: "1.4rem", fontWeight: 800 }}>R{HERO_PROFIT_EXAMPLE.salePrice}</span>
          </div>
          <div aria-hidden style={{ alignSelf: "center", color: tokens.colors.textSecondary, fontWeight: 700 }}>−</div>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.15rem", padding: "0.25rem 1.1rem" }}>
            <span style={{ fontSize: "0.7rem", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>
              Print &amp; ship
            </span>
            <span style={{ fontSize: "1.4rem", fontWeight: 800 }}>R{HERO_PROFIT_EXAMPLE.baseCost}</span>
          </div>
          <div aria-hidden style={{ alignSelf: "center", color: tokens.colors.textSecondary, fontWeight: 700 }}>−</div>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.15rem", padding: "0.25rem 1.1rem" }}>
            <span style={{ fontSize: "0.7rem", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>
              Platform fee
            </span>
            <span style={{ fontSize: "1.4rem", fontWeight: 800 }}>R{HERO_PROFIT_EXAMPLE.platformFee}</span>
          </div>
          <div aria-hidden style={{ alignSelf: "center", color: tokens.colors.textSecondary, fontWeight: 700 }}>=</div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "0.15rem",
              padding: "0.25rem 1.4rem",
              background: "linear-gradient(135deg,rgba(34,197,94,0.18),rgba(22,163,74,0.18))",
              borderRadius: 12,
            }}
          >
            <span style={{ fontSize: "0.7rem", color: "#86efac", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>
              You keep
            </span>
            <span
              style={{
                fontSize: "1.5rem",
                fontWeight: 800,
                background: "linear-gradient(135deg,#22c55e,#4ade80)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              R{HERO_PROFIT_EXAMPLE.yourTake}
            </span>
          </div>
        </motion.div>
        <motion.p
          variants={fadeUp}
          style={{
            fontSize: "0.8rem",
            color: "#94a3b8",
            marginTop: "0.75rem",
          }}
        >
          Per shirt sold. You set the price. You keep the markup.
        </motion.p>
      </motion.div>
    </section>
  );
}
