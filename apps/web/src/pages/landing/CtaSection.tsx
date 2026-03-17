import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { fadeUp, fadeIn } from "./shared";

export function CtaSection() {
  return (
    <section style={{ padding: "6rem 1.5rem", background: "#fff" }}>
      <motion.div
        initial="hidden" whileInView="visible" viewport={{ once: true }} variants={fadeIn}
        className="landing-cta-inner"
        style={{
          maxWidth: 900, margin: "0 auto", borderRadius: 32,
          background: "linear-gradient(135deg,#7c3aed 0%,#a855f7 30%,#ec4899 70%,#f59e0b 100%)",
          backgroundSize: "300% 300%",
          animation: "gradientShift 8s ease infinite",
          padding: "5rem 3rem", textAlign: "center", position: "relative", overflow: "hidden",
        }}
      >
        {/* Decorative circles */}
        <div style={{ position: "absolute", top: -60, right: -60, width: 200, height: 200, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.15)" }} />
        <div style={{ position: "absolute", bottom: -40, left: -40, width: 150, height: 150, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.1)" }} />
        <div style={{ position: "absolute", top: "50%", left: "50%", width: 300, height: 300, borderRadius: "50%", border: "1px solid rgba(255,255,255,0.08)", transform: "translate(-50%, -50%)" }} />

        {/* Floating decorative elements */}
        <motion.div
          animate={{ y: [0, -12, 0], rotate: [0, 5, 0] }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          style={{ position: "absolute", top: "15%", left: "8%", fontSize: "2rem", opacity: 0.3, pointerEvents: "none" }}
        >👕</motion.div>
        <motion.div
          animate={{ y: [0, 10, 0], rotate: [0, -5, 0] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 1 }}
          style={{ position: "absolute", bottom: "20%", right: "10%", fontSize: "2rem", opacity: 0.3, pointerEvents: "none" }}
        >🎨</motion.div>

        <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2rem, 4vw, 2.75rem)", fontWeight: 800, color: "#fff", marginBottom: "1rem", letterSpacing: "-0.02em", position: "relative" }}>
          Ready to start your brand?
        </motion.h2>
        <motion.p variants={fadeUp} style={{ color: "rgba(255,255,255,0.9)", fontSize: "1.15rem", maxWidth: 500, margin: "0 auto 2.5rem", lineHeight: 1.6, position: "relative" }}>
          Join hundreds of South African creators already earning with Zomieks. It's 100% free to start — no credit card needed.
        </motion.p>
        <motion.div variants={fadeUp} style={{ position: "relative" }}>
          <motion.div
            whileHover={{ scale: 1.05, y: -2 }}
            whileTap={{ scale: 0.98 }}
            style={{ display: "inline-block" }}
          >
            <Link to="/register" style={{
              display: "inline-flex", alignItems: "center", gap: "0.5rem",
              padding: "1.1rem 3rem", background: "#fff", color: "#7c3aed",
              borderRadius: 14, textDecoration: "none", fontWeight: 700, fontSize: "1.1rem",
              boxShadow: "0 8px 30px rgba(0,0,0,0.2)", transition: "box-shadow 0.3s",
            }}>
              Get started for free <span style={{ transition: "transform 0.2s", display: "inline-block" }}>→</span>
            </Link>
          </motion.div>
        </motion.div>
        <motion.p variants={fadeUp} style={{ color: "rgba(255,255,255,0.65)", fontSize: "0.85rem", marginTop: "1.5rem", position: "relative" }}>
          No credit card required · Setup in under 5 minutes
        </motion.p>
      </motion.div>
    </section>
  );
}
