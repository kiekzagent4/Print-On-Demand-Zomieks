import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { fadeUp, stagger, useCountUp } from "./shared";

/* ------------------------------------------------------------------ */
/*  EarnCounter — animated revenue for Step 4 illustration             */
/* ------------------------------------------------------------------ */
function EarnCounter() {
  const [val, ref] = useCountUp(12450, 2000);
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true }}
      transition={{ delay: 0.5 }}
      style={{
        fontSize: "2rem", fontWeight: 800, color: "#fff", lineHeight: 1,
        background: "linear-gradient(135deg,#22c55e,#4ade80)",
        WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
      }}
    >
      R{val.toLocaleString()}
    </motion.div>
  );
}

export function HowItWorksSection() {
  return (
    <div id="how-it-works">

    {/* ---- STEP 1: DESIGN ---- */}
    <section style={{ padding: "6rem 1.5rem", background: "#fff", minHeight: "75vh", display: "flex", alignItems: "center" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", width: "100%" }}>
        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.3 }} variants={stagger}>
          <motion.div variants={fadeUp} style={{ textAlign: "center", marginBottom: "1rem" }}>
            <span style={{
              display: "inline-block", padding: "0.4rem 1.25rem", borderRadius: 50, fontSize: "0.8rem", fontWeight: 700,
              background: "linear-gradient(135deg, rgba(124,58,237,0.1), rgba(168,85,247,0.1))",
              color: "#7c3aed", letterSpacing: "0.1em", textTransform: "uppercase",
            }}>STEP 01</span>
          </motion.div>
          <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2.5rem, 5vw, 4rem)", fontWeight: 800, color: "#0f172a", textAlign: "center", letterSpacing: "-0.03em", marginBottom: "1rem" }}>
            Design
          </motion.h2>
          <motion.p variants={fadeUp} style={{ color: "#64748b", fontSize: "1.15rem", textAlign: "center", maxWidth: 550, margin: "0 auto 3rem", lineHeight: 1.6 }}>
            Use our powerful canvas editor to create stunning t-shirt designs in minutes. Drag, drop, and bring your vision to life.
          </motion.p>

          {/* Animated t-shirt canvas illustration */}
          <motion.div variants={fadeUp} style={{ display: "flex", justifyContent: "center", marginBottom: "3rem" }}>
            <div style={{
              position: "relative", width: 420, height: 400, maxWidth: "100%",
            }}>
              {/* T-shirt silhouette */}
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.2 }}
                style={{
                  position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
                }}
              >
                <svg viewBox="0 0 300 320" width="300" height="320" style={{ filter: "drop-shadow(0 20px 40px rgba(0,0,0,0.08))" }}>
                  <path d="M60,50 L100,30 L120,45 Q150,60 180,45 L200,30 L240,50 L270,90 L230,110 L220,80 L220,290 L80,290 L80,80 L70,110 L30,90 Z" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="2" />
                  {/* Design area on shirt */}
                  <rect x="110" y="100" width="80" height="80" rx="8" fill="none" stroke="#c4b5fd" strokeWidth="1.5" strokeDasharray="6 4" opacity="0.6" />
                </svg>
              </motion.div>

              {/* Floating design elements that land on the shirt */}
              {[
                { emoji: "A", x: -40, y: 20, delay: 0.8, toX: 130, toY: 115, color: "#7c3aed", size: "1.8rem", fontWeight: 800 },
                { emoji: "★", x: 350, y: 50, delay: 1.1, toX: 175, toY: 110, color: "#ec4899", size: "1.4rem", fontWeight: 400 },
                { emoji: "●", x: 380, y: 250, delay: 1.4, toX: 195, toY: 155, color: "#f59e0b", size: "1rem", fontWeight: 400 },
                { emoji: "▲", x: -30, y: 300, delay: 1.7, toX: 115, toY: 160, color: "#06b6d4", size: "1.1rem", fontWeight: 400 },
              ].map((el, i) => (
                <motion.div
                  key={i}
                  initial={{ x: el.x, y: el.y, opacity: 0, scale: 1.5 }}
                  whileInView={{ x: el.toX, y: el.toY, opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.8, delay: el.delay, ease: [0.22, 1, 0.36, 1] }}
                  style={{
                    position: "absolute", fontSize: el.size, color: el.color,
                    fontWeight: el.fontWeight as number, pointerEvents: "none", zIndex: 2,
                  }}
                >{el.emoji}</motion.div>
              ))}

              {/* Floating toolbar */}
              <motion.div
                initial={{ opacity: 0, x: -60 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.5 }}
                style={{
                  position: "absolute", left: -20, top: "50%", transform: "translateY(-50%)",
                  background: "#fff", borderRadius: 16, padding: "0.75rem 0.5rem",
                  boxShadow: "0 8px 30px rgba(0,0,0,0.08)", border: "1px solid rgba(0,0,0,0.06)",
                  display: "flex", flexDirection: "column", gap: "0.5rem", zIndex: 3,
                }}
              >
                {["T", "□", "○", "✎"].map((tool, ti) => (
                  <motion.div
                    key={ti}
                    initial={{ opacity: 0, x: -10 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.7 + ti * 0.1 }}
                    style={{
                      width: 36, height: 36, borderRadius: 10,
                      background: ti === 0 ? "linear-gradient(135deg,#7c3aed,#a855f7)" : "#f8fafc",
                      color: ti === 0 ? "#fff" : "#64748b",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: "0.85rem", fontWeight: 700, cursor: "default",
                    }}
                  >{tool}</motion.div>
                ))}
              </motion.div>

              {/* Color palette */}
              <motion.div
                initial={{ opacity: 0, x: 60 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.6 }}
                style={{
                  position: "absolute", right: -10, top: "35%",
                  display: "flex", flexDirection: "column", gap: "0.4rem", zIndex: 3,
                }}
              >
                {["#7c3aed", "#ec4899", "#f59e0b", "#06b6d4", "#0f172a"].map((c, ci) => (
                  <motion.div
                    key={ci}
                    initial={{ scale: 0 }}
                    whileInView={{ scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.8 + ci * 0.08, type: "spring", stiffness: 300 }}
                    style={{
                      width: 24, height: 24, borderRadius: "50%", background: c,
                      border: ci === 0 ? "3px solid #c4b5fd" : "2px solid #e2e8f0",
                      cursor: "default", boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
                    }}
                  />
                ))}
              </motion.div>
            </div>
          </motion.div>

          <motion.div variants={fadeUp} style={{ textAlign: "center" }}>
            <Link to="/register" style={{
              display: "inline-flex", alignItems: "center", gap: "0.5rem",
              padding: "1rem 2.5rem", background: "linear-gradient(135deg,#7c3aed,#a855f7)",
              color: "#fff", borderRadius: 14, textDecoration: "none", fontWeight: 700,
              fontSize: "1.05rem", boxShadow: "0 8px 30px rgba(124,58,237,0.35)",
              transition: "transform 0.2s, box-shadow 0.2s",
            }}>
              Start designing for free <span>→</span>
            </Link>
          </motion.div>
        </motion.div>
      </div>
    </section>

    {/* ---- STEP 2: BUILD FREE WEBSITE ---- */}
    <section style={{ padding: "6rem 1.5rem", background: "#f8fafc", minHeight: "75vh", display: "flex", alignItems: "center" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", width: "100%" }}>
        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.3 }} variants={stagger}>
          <motion.div variants={fadeUp} style={{ textAlign: "center", marginBottom: "1rem" }}>
            <span style={{
              display: "inline-block", padding: "0.4rem 1.25rem", borderRadius: 50, fontSize: "0.8rem", fontWeight: 700,
              background: "linear-gradient(135deg, rgba(37,99,235,0.1), rgba(59,130,246,0.1))",
              color: "#2563eb", letterSpacing: "0.1em", textTransform: "uppercase",
            }}>STEP 02</span>
          </motion.div>
          <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2.5rem, 5vw, 4rem)", fontWeight: 800, color: "#0f172a", textAlign: "center", letterSpacing: "-0.03em", marginBottom: "1rem" }}>
            Build your free website
          </motion.h2>
          <motion.p variants={fadeUp} style={{ color: "#64748b", fontSize: "1.15rem", textAlign: "center", maxWidth: 550, margin: "0 auto 3rem", lineHeight: 1.6 }}>
            Pick a template, customize colors and fonts, add your products — your professional store is live in minutes.
          </motion.p>

          {/* Animated browser window building a website */}
          <motion.div variants={fadeUp} style={{ display: "flex", justifyContent: "center", marginBottom: "3rem" }}>
            <div style={{
              width: 560, maxWidth: "100%", borderRadius: 20, overflow: "hidden",
              boxShadow: "0 25px 60px rgba(0,0,0,0.1)", border: "1px solid rgba(0,0,0,0.08)",
              background: "#fff",
            }}>
              {/* Browser chrome */}
              <div style={{ background: "#f1f5f9", padding: "0.75rem 1rem", display: "flex", alignItems: "center", gap: "0.5rem", borderBottom: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", gap: "0.35rem" }}>
                  {["#ef4444", "#f59e0b", "#22c55e"].map((c) => (
                    <div key={c} style={{ width: 10, height: 10, borderRadius: "50%", background: c }} />
                  ))}
                </div>
                <div style={{ flex: 1, background: "#fff", borderRadius: 6, padding: "0.3rem 0.75rem", fontSize: "0.7rem", color: "#94a3b8", border: "1px solid #e2e8f0" }}>
                  yourstore.zomieks.co.za
                </div>
              </div>

              {/* Website sections building in */}
              <div style={{ padding: "1rem", minHeight: 300 }}>
                {/* Header */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.4, duration: 0.5 }}
                  style={{
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                    padding: "0.5rem 0.75rem", marginBottom: "0.75rem",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                    <div style={{ width: 20, height: 20, borderRadius: 4, background: "linear-gradient(135deg,#7c3aed,#a855f7)" }} />
                    <div style={{ width: 60, height: 8, borderRadius: 4, background: "#e2e8f0" }} />
                  </div>
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    {[40, 35, 45].map((w, i) => (
                      <div key={i} style={{ width: w, height: 6, borderRadius: 3, background: "#f1f5f9" }} />
                    ))}
                  </div>
                </motion.div>

                {/* Hero banner */}
                <motion.div
                  initial={{ opacity: 0, y: 20, scaleY: 0.8 }}
                  whileInView={{ opacity: 1, y: 0, scaleY: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.7, duration: 0.5 }}
                  style={{
                    height: 90, borderRadius: 12, marginBottom: "0.75rem",
                    background: "linear-gradient(135deg, #7c3aed 0%, #a855f7 50%, #ec4899 100%)",
                    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "0.4rem",
                  }}
                >
                  <div style={{ width: 120, height: 10, borderRadius: 5, background: "rgba(255,255,255,0.5)" }} />
                  <div style={{ width: 80, height: 6, borderRadius: 3, background: "rgba(255,255,255,0.3)" }} />
                </motion.div>

                {/* Product grid */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: 1.0, duration: 0.5 }}
                  style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.5rem", marginBottom: "0.75rem" }}
                >
                  {[
                    { bg: "linear-gradient(135deg,#ddd6fe,#c4b5fd)" },
                    { bg: "linear-gradient(135deg,#fce7f3,#fbcfe8)" },
                    { bg: "linear-gradient(135deg,#d1fae5,#a7f3d0)" },
                  ].map((p, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, scale: 0.8 }}
                      whileInView={{ opacity: 1, scale: 1 }}
                      viewport={{ once: true }}
                      transition={{ delay: 1.1 + i * 0.15 }}
                      style={{ borderRadius: 8, overflow: "hidden" }}
                    >
                      <div style={{ height: 60, background: p.bg, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <span style={{ fontSize: "1.5rem", opacity: 0.4 }}>👕</span>
                      </div>
                      <div style={{ padding: "0.35rem", background: "#fafbfc" }}>
                        <div style={{ width: "70%", height: 5, borderRadius: 2.5, background: "#e2e8f0", marginBottom: "0.2rem" }} />
                        <div style={{ width: "40%", height: 5, borderRadius: 2.5, background: "#c4b5fd" }} />
                      </div>
                    </motion.div>
                  ))}
                </motion.div>

                {/* Footer bar */}
                <motion.div
                  initial={{ opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: 1.5 }}
                  style={{ display: "flex", justifyContent: "center", gap: "0.75rem", padding: "0.5rem" }}
                >
                  {[30, 40, 35].map((w, i) => (
                    <div key={i} style={{ width: w, height: 4, borderRadius: 2, background: "#e2e8f0" }} />
                  ))}
                </motion.div>
              </div>

              {/* Color customization indicator */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: 1.7 }}
                style={{
                  display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.6rem 1rem",
                  borderTop: "1px solid #e2e8f0", background: "#fafbfc",
                }}
              >
                <span style={{ fontSize: "0.7rem", color: "#94a3b8", fontWeight: 600 }}>Theme:</span>
                {["#7c3aed", "#2563eb", "#059669", "#dc2626", "#0f172a"].map((c, i) => (
                  <motion.div
                    key={i}
                    initial={{ scale: 0 }}
                    whileInView={{ scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: 1.8 + i * 0.06, type: "spring", stiffness: 400 }}
                    style={{
                      width: 16, height: 16, borderRadius: "50%", background: c,
                      border: i === 0 ? "2px solid #c4b5fd" : "1px solid #e2e8f0",
                      cursor: "default",
                    }}
                  />
                ))}
              </motion.div>
            </div>
          </motion.div>

          <motion.div variants={fadeUp} style={{ textAlign: "center" }}>
            <Link to="/register" style={{
              display: "inline-flex", alignItems: "center", gap: "0.5rem",
              padding: "1rem 2.5rem", background: "linear-gradient(135deg,#2563eb,#3b82f6)",
              color: "#fff", borderRadius: 14, textDecoration: "none", fontWeight: 700,
              fontSize: "1.05rem", boxShadow: "0 8px 30px rgba(37,99,235,0.35)",
              transition: "transform 0.2s, box-shadow 0.2s",
            }}>
              Build your store for free <span>→</span>
            </Link>
          </motion.div>
        </motion.div>
      </div>
    </section>

    {/* ---- STEP 3: SELL ---- */}
    <section style={{ padding: "6rem 1.5rem", background: "#fff", minHeight: "75vh", display: "flex", alignItems: "center" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", width: "100%" }}>
        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.3 }} variants={stagger}>
          <motion.div variants={fadeUp} style={{ textAlign: "center", marginBottom: "1rem" }}>
            <span style={{
              display: "inline-block", padding: "0.4rem 1.25rem", borderRadius: 50, fontSize: "0.8rem", fontWeight: 700,
              background: "linear-gradient(135deg, rgba(5,150,105,0.1), rgba(16,185,129,0.1))",
              color: "#059669", letterSpacing: "0.1em", textTransform: "uppercase",
            }}>STEP 03</span>
          </motion.div>
          <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2.5rem, 5vw, 4rem)", fontWeight: 800, color: "#0f172a", textAlign: "center", letterSpacing: "-0.03em", marginBottom: "1rem" }}>
            Sell
          </motion.h2>
          <motion.p variants={fadeUp} style={{ color: "#64748b", fontSize: "1.15rem", textAlign: "center", maxWidth: 550, margin: "0 auto 3rem", lineHeight: 1.6 }}>
            Get your unique store link and share it everywhere — Instagram, TikTok, WhatsApp, Twitter. We handle printing, packing & delivery.
          </motion.p>

          {/* Phone with social sharing illustration */}
          <motion.div variants={fadeUp} style={{ display: "flex", justifyContent: "center", marginBottom: "3rem" }}>
            <div style={{ position: "relative", width: 420, height: 400, maxWidth: "100%" }}>
              {/* Phone mockup */}
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.3 }}
                style={{
                  position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)",
                  width: 160, height: 280, borderRadius: 28, background: "#0f172a",
                  boxShadow: "0 25px 60px rgba(0,0,0,0.15)", border: "3px solid #334155",
                  overflow: "hidden", zIndex: 2,
                }}
              >
                {/* Phone screen */}
                <div style={{ padding: "2rem 0.75rem 0.75rem", height: "100%", background: "#fff" }}>
                  {/* Notch */}
                  <div style={{ position: "absolute", top: 0, left: "50%", transform: "translateX(-50%)", width: 60, height: 18, background: "#0f172a", borderRadius: "0 0 12 12" }} />
                  {/* Store link */}
                  <motion.div
                    initial={{ opacity: 0 }}
                    whileInView={{ opacity: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.7 }}
                    style={{
                      background: "#f1f5f9", borderRadius: 8, padding: "0.35rem 0.5rem",
                      fontSize: "0.55rem", color: "#7c3aed", fontWeight: 600, textAlign: "center",
                      marginBottom: "0.5rem", marginTop: "0.5rem",
                    }}
                  >
                    zomieks.co.za/your-store
                  </motion.div>
                  {/* Mini product cards */}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.3rem" }}>
                    {[
                      { bg: "#ede9fe", color: "#7c3aed" },
                      { bg: "#fce7f3", color: "#ec4899" },
                    ].map((p, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, scale: 0.8 }}
                        whileInView={{ opacity: 1, scale: 1 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.9 + i * 0.15 }}
                        style={{
                          borderRadius: 6, overflow: "hidden", background: "#fafbfc",
                          border: "1px solid rgba(0,0,0,0.04)",
                        }}
                      >
                        <div style={{ height: 45, background: p.bg, display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <span style={{ fontSize: "1.2rem", opacity: 0.5 }}>👕</span>
                        </div>
                        <div style={{ padding: "0.25rem", fontSize: "0.45rem", color: p.color, fontWeight: 700 }}>R199</div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </motion.div>

              {/* Social media icons radiating outward */}
              {[
                { label: "IG", bg: "linear-gradient(135deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)", x: -85, y: -60, delay: 0.8 },
                { label: "TT", bg: "#000", x: 85, y: -50, delay: 1.0 },
                { label: "WA", bg: "#25D366", x: -95, y: 60, delay: 1.2 },
                { label: "X", bg: "#000", x: 95, y: 70, delay: 1.4 },
              ].map((social, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, scale: 0, x: 0, y: 0 }}
                  whileInView={{ opacity: 1, scale: 1, x: social.x, y: social.y }}
                  viewport={{ once: true }}
                  transition={{ delay: social.delay, duration: 0.6, type: "spring", stiffness: 200 }}
                  style={{
                    position: "absolute", left: "50%", top: "50%",
                    width: 48, height: 48, borderRadius: 14, background: social.bg,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    color: "#fff", fontWeight: 800, fontSize: "0.75rem",
                    boxShadow: "0 8px 25px rgba(0,0,0,0.15)", zIndex: 1,
                    marginLeft: -24, marginTop: -24,
                  }}
                >{social.label}</motion.div>
              ))}

              {/* Connecting dotted lines */}
              <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 0 }} viewBox="0 0 420 400">
                {[
                  { x1: 210, y1: 170, x2: 125, y2: 130 },
                  { x1: 210, y1: 170, x2: 295, y2: 140 },
                  { x1: 210, y1: 230, x2: 115, y2: 260 },
                  { x1: 210, y1: 230, x2: 305, y2: 270 },
                ].map((line, i) => (
                  <motion.line
                    key={i}
                    x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2}
                    stroke="#e2e8f0" strokeWidth="1.5" strokeDasharray="4 4"
                    initial={{ pathLength: 0, opacity: 0 }}
                    whileInView={{ pathLength: 1, opacity: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.6 + i * 0.2, duration: 0.5 }}
                  />
                ))}
              </svg>

              {/* Notification bubbles */}
              <motion.div
                initial={{ opacity: 0, scale: 0, x: 70, y: -100 }}
                whileInView={{ opacity: 1, scale: 1, x: 70, y: -100 }}
                viewport={{ once: true }}
                transition={{ delay: 1.8, type: "spring", stiffness: 300 }}
                style={{
                  position: "absolute", left: "50%", top: "50%",
                  background: "#fff", borderRadius: 12, padding: "0.4rem 0.75rem",
                  boxShadow: "0 8px 25px rgba(0,0,0,0.1)", border: "1px solid rgba(0,0,0,0.06)",
                  fontSize: "0.7rem", fontWeight: 700, color: "#059669", whiteSpace: "nowrap" as const, zIndex: 3,
                }}
              >
                New order! +R150
              </motion.div>
              <motion.div
                initial={{ opacity: 0, scale: 0, x: -90, y: 110 }}
                whileInView={{ opacity: 1, scale: 1, x: -90, y: 110 }}
                viewport={{ once: true }}
                transition={{ delay: 2.2, type: "spring", stiffness: 300 }}
                style={{
                  position: "absolute", left: "50%", top: "50%",
                  background: "#fff", borderRadius: 12, padding: "0.4rem 0.75rem",
                  boxShadow: "0 8px 25px rgba(0,0,0,0.1)", border: "1px solid rgba(0,0,0,0.06)",
                  fontSize: "0.7rem", fontWeight: 700, color: "#7c3aed", whiteSpace: "nowrap" as const, zIndex: 3,
                }}
              >
                Order shipped!
              </motion.div>
            </div>
          </motion.div>

          <motion.div variants={fadeUp} style={{ textAlign: "center" }}>
            <Link to="/register" style={{
              display: "inline-flex", alignItems: "center", gap: "0.5rem",
              padding: "1rem 2.5rem", background: "linear-gradient(135deg,#059669,#10b981)",
              color: "#fff", borderRadius: 14, textDecoration: "none", fontWeight: 700,
              fontSize: "1.05rem", boxShadow: "0 8px 30px rgba(5,150,105,0.35)",
              transition: "transform 0.2s, box-shadow 0.2s",
            }}>
              Start selling today <span>→</span>
            </Link>
          </motion.div>
        </motion.div>
      </div>
    </section>

    {/* ---- STEP 4: EARN ---- */}
    <section style={{ padding: "6rem 1.5rem", background: "#f8fafc", minHeight: "75vh", display: "flex", alignItems: "center" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", width: "100%" }}>
        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.3 }} variants={stagger}>
          <motion.div variants={fadeUp} style={{ textAlign: "center", marginBottom: "1rem" }}>
            <span style={{
              display: "inline-block", padding: "0.4rem 1.25rem", borderRadius: 50, fontSize: "0.8rem", fontWeight: 700,
              background: "linear-gradient(135deg, rgba(217,119,6,0.1), rgba(245,158,11,0.1))",
              color: "#d97706", letterSpacing: "0.1em", textTransform: "uppercase",
            }}>STEP 04</span>
          </motion.div>
          <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2.5rem, 5vw, 4rem)", fontWeight: 800, color: "#0f172a", textAlign: "center", letterSpacing: "-0.03em", marginBottom: "1rem" }}>
            Earn
          </motion.h2>
          <motion.p variants={fadeUp} style={{ color: "#64748b", fontSize: "1.15rem", textAlign: "center", maxWidth: 550, margin: "0 auto 3rem", lineHeight: 1.6 }}>
            Get paid for every sale. Track your revenue, orders, and profits in real-time. Withdraw to your bank anytime over R100.
          </motion.p>

          {/* Animated dashboard card */}
          <motion.div variants={fadeUp} style={{ display: "flex", justifyContent: "center", marginBottom: "3rem" }}>
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.3 }}
              style={{
                width: 480, maxWidth: "100%", background: "#fff", borderRadius: 24,
                boxShadow: "0 25px 60px rgba(0,0,0,0.08)", border: "1px solid rgba(0,0,0,0.06)",
                overflow: "hidden",
              }}
            >
              {/* Dashboard header */}
              <div style={{
                background: "linear-gradient(135deg,#0f172a,#1e293b)", padding: "1.25rem 1.5rem",
                display: "flex", justifyContent: "space-between", alignItems: "center",
              }}>
                <div>
                  <div style={{ fontSize: "0.7rem", color: "#94a3b8", fontWeight: 600, marginBottom: "0.25rem" }}>Total Earnings</div>
                  <EarnCounter />
                </div>
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: 1.2 }}
                  style={{
                    background: "linear-gradient(135deg,#059669,#10b981)", color: "#fff",
                    padding: "0.5rem 1.25rem", borderRadius: 10, fontSize: "0.8rem", fontWeight: 700,
                    cursor: "default",
                  }}
                >
                  Withdraw
                </motion.div>
              </div>

              {/* Stats row */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", borderBottom: "1px solid #f1f5f9" }}>
                {[
                  { label: "Orders", value: "24", icon: "📦", color: "#7c3aed" },
                  { label: "Products", value: "6", icon: "👕", color: "#2563eb" },
                  { label: "Conversion", value: "3.2%", icon: "📊", color: "#059669" },
                ].map((stat, i) => (
                  <motion.div
                    key={stat.label}
                    initial={{ opacity: 0, y: 10 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.8 + i * 0.12 }}
                    style={{
                      padding: "1rem 1.25rem", textAlign: "center",
                      borderRight: i < 2 ? "1px solid #f1f5f9" : "none",
                    }}
                  >
                    <div style={{ fontSize: "0.65rem", color: "#94a3b8", fontWeight: 600, marginBottom: "0.25rem" }}>{stat.icon} {stat.label}</div>
                    <div style={{ fontSize: "1.25rem", fontWeight: 800, color: stat.color }}>{stat.value}</div>
                  </motion.div>
                ))}
              </div>

              {/* Mini chart */}
              <div style={{ padding: "1.25rem 1.5rem" }}>
                <div style={{ fontSize: "0.7rem", fontWeight: 700, color: "#94a3b8", marginBottom: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>Revenue this month</div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: "0.35rem", height: 80 }}>
                  {[25, 40, 30, 55, 45, 70, 60, 85, 75, 95, 80, 100].map((h, i) => (
                    <motion.div
                      key={i}
                      initial={{ height: 0, opacity: 0 }}
                      whileInView={{ height: `${h}%`, opacity: 1 }}
                      viewport={{ once: true }}
                      transition={{ delay: 1.0 + i * 0.06, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                      style={{
                        flex: 1, borderRadius: 4,
                        background: i === 11 ? "linear-gradient(180deg,#7c3aed,#a855f7)" : "linear-gradient(180deg,#e2e8f0,#f1f5f9)",
                        minHeight: 4,
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Floating earnings indicators */}
              <motion.div
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 2.0 }}
                style={{
                  display: "flex", justifyContent: "center", gap: "0.5rem", padding: "0 1.5rem 1.25rem",
                }}
              >
                {[
                  { text: "+R299", color: "#059669" },
                  { text: "+R149", color: "#059669" },
                  { text: "+R399", color: "#059669" },
                ].map((earn, i) => (
                  <motion.span
                    key={i}
                    initial={{ opacity: 0, y: 10 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 2.1 + i * 0.15 }}
                    style={{
                      background: "rgba(5,150,105,0.08)", color: earn.color,
                      padding: "0.25rem 0.75rem", borderRadius: 50, fontSize: "0.75rem",
                      fontWeight: 700,
                    }}
                  >{earn.text}</motion.span>
                ))}
              </motion.div>
            </motion.div>
          </motion.div>

          <motion.div variants={fadeUp} style={{ textAlign: "center" }}>
            <Link to="/register" style={{
              display: "inline-flex", alignItems: "center", gap: "0.5rem",
              padding: "1rem 2.5rem", background: "linear-gradient(135deg,#d97706,#f59e0b)",
              color: "#fff", borderRadius: 14, textDecoration: "none", fontWeight: 700,
              fontSize: "1.05rem", boxShadow: "0 8px 30px rgba(217,119,6,0.35)",
              transition: "transform 0.2s, box-shadow 0.2s",
            }}>
              Start earning today <span>→</span>
            </Link>
          </motion.div>
        </motion.div>
      </div>
    </section>

    </div>
  );
}
