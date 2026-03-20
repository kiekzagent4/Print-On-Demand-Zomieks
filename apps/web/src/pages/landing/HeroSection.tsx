import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { fadeUp, stagger, HERO_CATEGORIES } from "./shared";

export function HeroSection() {
  return (
    <section style={{
      position: "relative", minHeight: "100vh", display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center", textAlign: "center",
      padding: window.innerWidth <= 768 ? "4rem 1.25rem 2rem" : "8rem 1.25rem 4rem", overflow: "hidden",
      background: "radial-gradient(ellipse 80% 60% at 50% -20%, rgba(124,58,237,0.12) 0%, transparent 70%)",
    }}>
      {/* Animated mesh gradient background */}
      <div style={{
        position: "absolute", inset: 0, pointerEvents: "none",
        background: "radial-gradient(ellipse at 20% 50%, rgba(123, 44, 191, 0.06) 0%, transparent 50%), radial-gradient(ellipse at 80% 20%, rgba(99, 102, 241, 0.05) 0%, transparent 50%), radial-gradient(ellipse at 40% 80%, rgba(249, 112, 102, 0.04) 0%, transparent 50%)",
      }} />
      {/* Animated background orbs with floating animation */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, y: [0, -15, 0] }}
        transition={{ opacity: { duration: 1.5 }, y: { duration: 6, repeat: Infinity, ease: "easeInOut" } }}
        style={{ position: "absolute", top: "10%", left: "8%", width: 300, height: 300, borderRadius: "50%", background: "radial-gradient(circle, rgba(124,58,237,0.1), transparent 70%)", filter: "blur(40px)", pointerEvents: "none" }}
      />
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, y: [0, 12, 0] }}
        transition={{ opacity: { duration: 1.5, delay: 0.3 }, y: { duration: 8, repeat: Infinity, ease: "easeInOut", delay: 1 } }}
        style={{ position: "absolute", bottom: "15%", right: "5%", width: 400, height: 400, borderRadius: "50%", background: "radial-gradient(circle, rgba(236,72,153,0.07), transparent 70%)", filter: "blur(50px)", pointerEvents: "none" }}
      />
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, x: [0, 10, 0] }}
        transition={{ opacity: { duration: 1.5, delay: 0.6 }, x: { duration: 7, repeat: Infinity, ease: "easeInOut", delay: 2 } }}
        style={{ position: "absolute", top: "40%", right: "20%", width: 200, height: 200, borderRadius: "50%", background: "radial-gradient(circle, rgba(59,130,246,0.07), transparent 70%)", filter: "blur(30px)", pointerEvents: "none" }}
      />
      {/* Extra floating accent blob */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, y: [0, -10, 0], x: [0, 8, 0] }}
        transition={{ opacity: { duration: 2, delay: 0.8 }, y: { duration: 9, repeat: Infinity, ease: "easeInOut" }, x: { duration: 7, repeat: Infinity, ease: "easeInOut" } }}
        style={{ position: "absolute", top: "60%", left: "15%", width: 250, height: 250, borderRadius: "50%", background: "radial-gradient(circle, rgba(245, 158, 11, 0.05), transparent 70%)", filter: "blur(45px)", pointerEvents: "none" }}
      />

      <motion.div initial="hidden" animate="visible" variants={stagger} style={{ position: "relative", zIndex: 10, maxWidth: 900 }}>
        {/* Badge */}
        <motion.div variants={fadeUp} style={{
          display: "inline-flex", alignItems: "center", gap: "0.5rem",
          background: "linear-gradient(135deg,rgba(22,163,74,0.1),rgba(34,197,94,0.1))",
          border: "1px solid rgba(22,163,74,0.2)", borderRadius: 50, padding: "0.4rem 1.25rem",
          marginBottom: "2rem", fontSize: "0.85rem", fontWeight: 600, color: "#16a34a",
        }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#16a34a", animation: "pulse 2s infinite" }} />
          🎉 100% free to start — no credit card needed
        </motion.div>

        {/* Headline */}
        <motion.h1 variants={fadeUp} style={{
          fontSize: "clamp(2.75rem, 6vw, 5rem)", fontWeight: 800, lineHeight: 1.05,
          color: "#0f172a", marginBottom: "1.5rem", letterSpacing: "-0.03em",
        }}>
          What will you{" "}
          <span style={{
            background: "linear-gradient(135deg,#7c3aed,#ec4899,#f59e0b)",
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
            backgroundSize: "200% 200%",
            animation: "gradientShift 4s ease infinite",
          }}>create</span>{" "}
          today?
        </motion.h1>

        {/* Subheadline */}
        <motion.p variants={fadeUp} style={{
          fontSize: "clamp(1.1rem, 2vw, 1.35rem)", color: "#64748b",
          maxWidth: 620, margin: "0 auto 2.5rem", lineHeight: 1.6, fontWeight: 400,
        }}>
          Design custom t-shirts, launch a beautiful online store, and start earning —
          100% free to start. No subscriptions. We only take a 15% fee when you make a sale.
        </motion.p>

        {/* CTA Buttons */}
        <motion.div variants={fadeUp} style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap", marginBottom: "3rem" }}>
          <Link to="/register" style={{
            display: "inline-flex", alignItems: "center", gap: "0.5rem",
            padding: "1rem 2.5rem", background: "linear-gradient(135deg,#7c3aed,#a855f7)",
            color: "#fff", borderRadius: 14, textDecoration: "none", fontWeight: 700,
            fontSize: "1.1rem", boxShadow: "0 8px 30px rgba(124,58,237,0.35)",
            transition: "transform 0.2s, box-shadow 0.2s",
          }}>
            Start designing — it's free
            <span style={{ fontSize: "1.2rem" }}>→</span>
          </Link>
          <a href="#how-it-works" style={{
            display: "inline-flex", alignItems: "center", gap: "0.5rem",
            padding: "1rem 2rem", background: "rgba(15,23,42,0.04)",
            color: "#0f172a", borderRadius: 14, textDecoration: "none", fontWeight: 600,
            fontSize: "1.05rem", border: "1px solid rgba(15,23,42,0.1)",
            transition: "background 0.2s",
          }}>
            <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, borderRadius: "50%", background: "#0f172a", color: "#fff", fontSize: "0.7rem" }}>▶</span>
            See how it works
          </a>
        </motion.div>

        {/* Category pills */}
        <motion.div variants={fadeUp} style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
          {HERO_CATEGORIES.map((cat, i) => (
            <motion.div
              key={cat.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8 + i * 0.08 }}
              whileHover={{ scale: 1.05, y: -3 }}
              style={{
                display: "flex", alignItems: "center", gap: "0.5rem",
                padding: "0.5rem 1.25rem", background: "#fff",
                borderRadius: 50, boxShadow: "0 4px 15px rgba(0,0,0,0.06)",
                border: "1px solid rgba(0,0,0,0.04)", cursor: "pointer",
                fontSize: "0.85rem", fontWeight: 600, color: "#334155",
                transition: "box-shadow 0.2s",
              }}
            >
              <span style={{
                width: 28, height: 28, borderRadius: "50%", background: cat.gradient,
                display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.85rem",
              }}>{cat.icon}</span>
              {cat.label}
            </motion.div>
          ))}
        </motion.div>
      </motion.div>

      {/* Hero visual — floating cards */}
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, delay: 1.0 }}
        style={{ position: "relative", zIndex: 5, marginTop: "4rem", width: "100%", maxWidth: 1000 }}
      >
        <div style={{ display: "flex", justifyContent: "center", gap: "1.5rem", perspective: 1000, flexWrap: "wrap" }}>
          {[
            { title: "Your Design", emoji: "🎨", bg: "linear-gradient(135deg,#ede9fe,#f5f3ff)", rotate: -6 },
            { title: "Your Store", emoji: "🏪", bg: "linear-gradient(135deg,#dbeafe,#eff6ff)", rotate: 0 },
            { title: "Your Profit", emoji: "💰", bg: "linear-gradient(135deg,#d1fae5,#ecfdf5)", rotate: 6 },
          ].map((card, i) => (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, y: 60, rotateY: 20 }}
              animate={{ opacity: 1, y: 0, rotateY: 0 }}
              transition={{ delay: 1.2 + i * 0.15, duration: 0.7 }}
              whileHover={{ scale: 1.05, rotateZ: 0, y: -10 }}
              style={{
                width: 220, padding: "2rem 1.5rem", borderRadius: 24,
                background: card.bg, border: "1px solid rgba(0,0,0,0.04)",
                boxShadow: "0 20px 50px rgba(0,0,0,0.06)",
                textAlign: "center", transform: `rotate(${card.rotate}deg)`,
                cursor: "pointer", transition: "box-shadow 0.3s",
              }}
            >
              <div style={{ fontSize: "3rem", marginBottom: "0.75rem" }}>{card.emoji}</div>
              <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "#0f172a" }}>{card.title}</div>
              <div style={{ color: "#64748b", fontSize: "0.85rem", marginTop: "0.5rem" }}>
                {i === 0 ? "Canvas editor" : i === 1 ? "10 pro templates" : "85% of markup"}
              </div>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </section>
  );
}
