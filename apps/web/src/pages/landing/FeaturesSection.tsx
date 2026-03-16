import { motion } from "framer-motion";
import { fadeUp, stagger, scaleIn, useTilt, FEATURES } from "./shared";

export function FeaturesSection() {
  const tilt = useTilt();

  return (
    <section id="features" style={{ padding: "6rem 1.5rem", background: "#f8fafc" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger} style={{ textAlign: "center", marginBottom: "4rem" }}>
          <motion.p variants={fadeUp} style={{ fontSize: "0.85rem", fontWeight: 700, color: "#7c3aed", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.75rem" }}>Features</motion.p>
          <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2rem, 4vw, 3rem)", fontWeight: 800, color: "#0f172a", marginBottom: "1rem", letterSpacing: "-0.02em" }}>
            Everything you need to succeed
          </motion.h2>
          <motion.p variants={fadeUp} style={{ color: "#64748b", fontSize: "1.15rem", maxWidth: 550, margin: "0 auto", lineHeight: 1.6 }}>
            A complete toolkit to design, launch, and grow your print-on-demand brand.
          </motion.p>
        </motion.div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "1.5rem" }}>
          {FEATURES.map((feat, i) => (
            <motion.div
              key={feat.title}
              initial="hidden" whileInView="visible" viewport={{ once: true }}
              variants={scaleIn}
              transition={{ delay: i * 0.08 }}
              onMouseMove={tilt.onMouseMove}
              onMouseLeave={(e) => {
                tilt.onMouseLeave(e);
                e.currentTarget.style.border = "1px solid rgba(0,0,0,0.04)";
                e.currentTarget.style.boxShadow = "0 4px 20px rgba(0,0,0,0.02)";
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.border = `1px solid ${feat.color}30`;
                e.currentTarget.style.boxShadow = `0 20px 40px ${feat.color}12`;
              }}
              style={{
                padding: "2rem", borderRadius: 20, background: "#fff",
                border: "1px solid rgba(0,0,0,0.04)",
                boxShadow: "0 4px 20px rgba(0,0,0,0.02)",
                transition: "border 0.3s ease, box-shadow 0.3s ease, transform 0.15s ease",
                cursor: "default", willChange: "transform",
              }}
            >
              <motion.div
                initial={{ scale: 1 }}
                whileInView={{ scale: [1, 1.2, 1] }}
                viewport={{ once: true }}
                transition={{ delay: 0.3 + i * 0.1, duration: 0.5 }}
                style={{
                  width: 56, height: 56, borderRadius: 16, background: feat.bg,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: "1.5rem", marginBottom: "1.25rem",
                }}
              >{feat.icon}</motion.div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "#0f172a", marginBottom: "0.5rem" }}>{feat.title}</h3>
              <p style={{ color: "#64748b", lineHeight: 1.65, fontSize: "0.95rem", margin: 0 }}>{feat.text}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
