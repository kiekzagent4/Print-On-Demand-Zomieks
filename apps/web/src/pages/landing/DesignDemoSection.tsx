/* ------------------------------------------------------------------ *
 *  DesignDemoSection — Interactive before/after slider showing a       *
 *  blank t-shirt morphing into a finished product                     *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { fadeUp } from "./shared";

/* ---- T-shirt SVG path (from design-tool templates/tshirt.ts) ---- */
const TSHIRT_PATH = [
  [200, 58], [250, 78], [300, 58], [360, 48], [440, 110], [470, 195],
  [420, 210], [365, 150], [365, 520], [355, 540], [260, 545], [250, 548],
  [240, 545], [145, 540], [135, 520], [135, 150], [80, 210], [30, 195],
  [60, 110], [140, 48],
] as const;

const COLLAR = { cx: 250, cy: 62, rx: 52, ry: 22 };
const VB = "0 0 500 600";

function TshirtSvg({ color, children }: { color: string; children?: React.ReactNode }) {
  const d = TSHIRT_PATH.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x},${y}`).join(" ") + "Z";
  return (
    <svg viewBox={VB} style={{ width: "100%", height: "100%", display: "block" }}>
      {/* Shadow */}
      <defs>
        <filter id="shirt-shadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="6" stdDeviation="12" floodOpacity="0.10" />
        </filter>
      </defs>
      <path d={d} fill={color} stroke="rgba(0,0,0,0.08)" strokeWidth="1.5" filter="url(#shirt-shadow)" />
      <ellipse cx={COLLAR.cx} cy={COLLAR.cy} rx={COLLAR.rx} ry={COLLAR.ry} fill="#f0f0f0" stroke="rgba(0,0,0,0.1)" strokeWidth="1" />
      {children}
    </svg>
  );
}

export function DesignDemoSection() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [sliderPos, setSliderPos] = useState(75); // percentage
  const dragging = useRef(false);
  const animated = useRef(false);

  // Animate slider from 75% → 35% on scroll into view
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !animated.current) {
          animated.current = true;
          let start: number | null = null;
          const from = 75;
          const to = 35;
          const duration = 1200;
          const tick = (ts: number) => {
            if (!start) start = ts;
            const progress = Math.min((ts - start) / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            setSliderPos(from + (to - from) * eased);
            if (progress < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }
      },
      { threshold: 0.4 },
    );
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const handlePointerDown = useCallback(() => {
    dragging.current = true;
  }, []);

  const handlePointerUp = useCallback(() => {
    dragging.current = false;
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragging.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    setSliderPos(Math.max(5, Math.min(95, x)));
  }, []);

  return (
    <section
      style={{
        padding: "clamp(3rem, 8vw, 6rem) clamp(1rem, 4vw, 2rem)",
        maxWidth: 900,
        margin: "0 auto",
      }}
    >
      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.2 }}
        variants={fadeUp}
        style={{ textAlign: "center", marginBottom: "2.5rem" }}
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
          See Your Design Come to Life
        </h2>
        <p style={{ color: "#64748b", fontSize: "clamp(0.95rem, 2vw, 1.1rem)", maxWidth: 500, margin: "0 auto" }}>
          Drag the slider to reveal the magic.
        </p>
      </motion.div>

      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true }}
        variants={fadeUp}
      >
        <div
          ref={containerRef}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          style={{
            position: "relative",
            width: "100%",
            maxWidth: 480,
            aspectRatio: "5/6",
            margin: "0 auto",
            cursor: "ew-resize",
            userSelect: "none",
            touchAction: "none",
            background: "#e8eaf0",
            borderRadius: 24,
            overflow: "hidden",
          }}
        >
          {/* Before — blank white tee (full layer) */}
          <div style={{ position: "absolute", inset: 0, padding: "8%" }}>
            <TshirtSvg color="#FFFFFF" />
            {/* "Before" label */}
            <div
              style={{
                position: "absolute",
                top: 16,
                left: 16,
                background: "rgba(255,255,255,0.85)",
                borderRadius: 8,
                padding: "4px 10px",
                fontSize: "0.7rem",
                fontWeight: 700,
                color: "#94a3b8",
                backdropFilter: "blur(4px)",
              }}
            >
              BEFORE
            </div>
          </div>

          {/* After — designed tee (clipped) */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              padding: "8%",
              clipPath: `inset(0 ${100 - sliderPos}% 0 0)`,
            }}
          >
            <TshirtSvg color="#1A1A1A">
              {/* Sample design overlay in the chest area */}
              <g transform="translate(170, 130)">
                {/* Gradient background for design area */}
                <rect width="160" height="180" rx="4" fill="url(#designGrad)" opacity="0.9" />
                <defs>
                  <linearGradient id="designGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#7c3aed" />
                    <stop offset="50%" stopColor="#a855f7" />
                    <stop offset="100%" stopColor="#ec4899" />
                  </linearGradient>
                </defs>
                {/* Text on the design */}
                <text x="80" y="70" textAnchor="middle" fill="#fff" fontWeight="800" fontSize="22" fontFamily="Inter, system-ui, sans-serif">
                  CREATE
                </text>
                <text x="80" y="100" textAnchor="middle" fill="rgba(255,255,255,0.8)" fontWeight="600" fontSize="14" fontFamily="Inter, system-ui, sans-serif">
                  YOUR BRAND
                </text>
                {/* Decorative star */}
                <text x="80" y="145" textAnchor="middle" fontSize="28">
                  &#9733;
                </text>
              </g>
            </TshirtSvg>
            {/* "After" label */}
            <div
              style={{
                position: "absolute",
                top: 16,
                left: 16,
                background: "rgba(124,58,237,0.9)",
                borderRadius: 8,
                padding: "4px 10px",
                fontSize: "0.7rem",
                fontWeight: 700,
                color: "#fff",
              }}
            >
              AFTER
            </div>
          </div>

          {/* Slider divider line */}
          <div
            onPointerDown={handlePointerDown}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${sliderPos}%`,
              transform: "translateX(-50%)",
              width: 3,
              background: "#7c3aed",
              zIndex: 10,
              cursor: "ew-resize",
            }}
          >
            {/* Handle circle */}
            <div
              style={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                width: 40,
                height: 40,
                borderRadius: "50%",
                background: "#7c3aed",
                border: "3px solid #fff",
                boxShadow: "0 4px 16px rgba(124,58,237,0.35)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                fontSize: "0.75rem",
                fontWeight: 700,
              }}
            >
              &#8596;
            </div>
          </div>
        </div>

        {/* CTA */}
        <div style={{ textAlign: "center", marginTop: "2rem" }}>
          <Link
            to="/register"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "14px 32px",
              borderRadius: 14,
              background: "linear-gradient(135deg, #7c3aed, #a855f7)",
              color: "#fff",
              fontWeight: 700,
              fontSize: "1rem",
              textDecoration: "none",
              boxShadow: "0 8px 24px rgba(124,58,237,0.25)",
              transition: "transform 0.15s, box-shadow 0.15s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = "translateY(-2px)";
              e.currentTarget.style.boxShadow = "0 12px 32px rgba(124,58,237,0.35)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "0 8px 24px rgba(124,58,237,0.25)";
            }}
          >
            Try it yourself &mdash; it&rsquo;s free <span>&rarr;</span>
          </Link>
        </div>
      </motion.div>
    </section>
  );
}
