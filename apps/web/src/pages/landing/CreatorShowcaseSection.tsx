/* ------------------------------------------------------------------ *
 *  CreatorShowcaseSection — Auto-rotating creator spotlight carousel   *
 * ------------------------------------------------------------------ */

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { fadeUp, FEATURED_CREATORS } from "./shared";

export function CreatorShowcaseSection() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  const next = useCallback(() => {
    setActive((prev) => (prev + 1) % FEATURED_CREATORS.length);
  }, []);

  // Auto-rotate every 6 seconds
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(next, 6000);
    return () => clearInterval(timer);
  }, [paused, next]);

  const creator = FEATURED_CREATORS[active];

  return (
    <section
      style={{
        padding: "clamp(3rem, 8vw, 6rem) clamp(1rem, 4vw, 2rem)",
        maxWidth: 1100,
        margin: "0 auto",
      }}
    >
      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.2 }}
        variants={fadeUp}
        style={{ textAlign: "center", marginBottom: "3rem" }}
      >
        <h2
          style={{
            fontSize: "clamp(1.75rem, 4vw, 2.5rem)",
            fontWeight: 800,
            background: "linear-gradient(135deg, #1e293b, #7c3aed)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            marginBottom: "0.75rem",
          }}
        >
          Meet Our Top Creators
        </h2>
        <p style={{ color: "#64748b", fontSize: "clamp(0.95rem, 2vw, 1.1rem)", maxWidth: 500, margin: "0 auto" }}>
          Real people building real brands on Zomieks.
        </p>
      </motion.div>

      <div
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        style={{
          position: "relative",
          background: "linear-gradient(135deg, #faf5ff, #ede9fe, #e0e7ff)",
          borderRadius: 24,
          padding: "clamp(1.5rem, 4vw, 3rem)",
          minHeight: 280,
          overflow: "hidden",
        }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={active}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="creator-slide"
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 2fr 1fr",
              gap: "clamp(1rem, 3vw, 2rem)",
              alignItems: "center",
            }}
          >
            {/* Left: Avatar + info */}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.75rem" }}>
              <div
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: "50%",
                  background: `linear-gradient(135deg, ${creator.color}, ${creator.color}99)`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#fff",
                  fontWeight: 800,
                  fontSize: "1.3rem",
                  boxShadow: `0 8px 24px ${creator.color}30`,
                }}
              >
                {creator.avatar}
              </div>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontWeight: 700, fontSize: "1.05rem", color: "#1e293b" }}>
                  {creator.name}
                </div>
                <div style={{ fontSize: "0.82rem", color: "#64748b", marginTop: 2 }}>
                  {creator.tagline}
                </div>
              </div>
            </div>

            {/* Center: Product mockups */}
            <div style={{ display: "flex", gap: "clamp(0.5rem, 2vw, 1rem)", justifyContent: "center" }}>
              {creator.products.map((product, pi) => (
                <div
                  key={pi}
                  style={{
                    width: "clamp(100px, 18vw, 160px)",
                    aspectRatio: "5/6",
                    borderRadius: 16,
                    background: "#fff",
                    boxShadow: "0 4px 20px rgba(0,0,0,0.06)",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    padding: "1rem 0.5rem",
                  }}
                >
                  <div
                    style={{
                      width: "60%",
                      aspectRatio: "1",
                      borderRadius: 12,
                      background: `linear-gradient(135deg, ${creator.color}15, ${creator.color}30)`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "2rem",
                    }}
                  >
                    👕
                  </div>
                  <span style={{ fontSize: "0.72rem", fontWeight: 600, color: "#475569", textAlign: "center" }}>
                    {product}
                  </span>
                </div>
              ))}
            </div>

            {/* Right: Stats + CTA */}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.75rem" }}>
              <div
                style={{
                  background: "rgba(255,255,255,0.8)",
                  borderRadius: 14,
                  padding: "0.75rem 1.25rem",
                  textAlign: "center",
                  backdropFilter: "blur(8px)",
                }}
              >
                <div style={{ fontSize: "0.7rem", color: "#64748b", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Earned
                </div>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#059669" }}>
                  {creator.earnings}
                </div>
              </div>
              <div style={{ fontSize: "0.82rem", color: "#64748b" }}>
                {creator.productCount} products
              </div>
              <Link
                to={`/store/${creator.slug}`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "8px 20px",
                  borderRadius: 12,
                  background: creator.color,
                  color: "#fff",
                  fontWeight: 700,
                  fontSize: "0.82rem",
                  textDecoration: "none",
                  transition: "transform 0.15s, box-shadow 0.15s",
                  boxShadow: `0 4px 16px ${creator.color}30`,
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-2px)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; }}
              >
                Visit Store <span>&rarr;</span>
              </Link>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Dot indicators */}
        <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: "1.5rem" }}>
          {FEATURED_CREATORS.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setActive(i)}
              style={{
                width: active === i ? 24 : 8,
                height: 8,
                borderRadius: 4,
                border: "none",
                background: active === i ? "#7c3aed" : "#cbd5e1",
                cursor: "pointer",
                transition: "all 0.3s ease",
                padding: 0,
              }}
            />
          ))}
        </div>
      </div>

      {/* Mobile responsive */}
      <style>{`
        @media (max-width: 768px) {
          .creator-slide {
            grid-template-columns: 1fr !important;
            text-align: center;
            gap: 1.5rem !important;
          }
        }
      `}</style>
    </section>
  );
}
