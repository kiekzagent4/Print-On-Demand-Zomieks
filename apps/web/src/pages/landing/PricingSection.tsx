import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { fadeUp, stagger, scaleIn, PRICING } from "./shared";

export function PricingSection() {
  return (
    <section id="pricing" style={{ padding: "6rem 1.5rem", background: "#f8fafc" }}>
      <div style={{ maxWidth: 950, margin: "0 auto" }}>
        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger} style={{ textAlign: "center", marginBottom: "4rem" }}>
          <motion.p variants={fadeUp} style={{ fontSize: "0.85rem", fontWeight: 700, color: "#7c3aed", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.75rem" }}>Pricing</motion.p>
          <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2rem, 4vw, 3rem)", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.02em", marginBottom: "1rem" }}>
            Start free. Upgrade when you're ready.
          </motion.h2>
          <motion.p variants={fadeUp} style={{ color: "#64748b", fontSize: "1.15rem" }}>No hidden costs. Start for free and only upgrade when your store takes off.</motion.p>
        </motion.div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "2rem", maxWidth: 780, margin: "0 auto" }}>
          {PRICING.map((plan, i) => (
            <motion.div
              key={plan.name}
              initial="hidden" whileInView="visible" viewport={{ once: true }}
              variants={scaleIn} transition={{ delay: i * 0.1 }}
              style={{
                background: plan.highlight ? "linear-gradient(135deg,#0f172a 0%,#1e293b 100%)" : "#fff",
                color: plan.highlight ? "#fff" : "#0f172a",
                borderRadius: 24, padding: "2.5rem 2rem",
                border: plan.highlight ? "1px solid rgba(124,58,237,0.3)" : "1px solid rgba(0,0,0,0.06)",
                boxShadow: plan.highlight ? "0 20px 60px rgba(15,23,42,0.2)" : "0 4px 20px rgba(0,0,0,0.03)",
                position: "relative", overflow: "hidden",
              }}
            >
              {plan.highlight && (
                <div style={{
                  position: "absolute", top: 0, left: 0, right: 0, height: 4,
                  background: "linear-gradient(90deg,#7c3aed,#ec4899,#f59e0b)",
                }} />
              )}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                <h3 style={{ fontSize: "1.35rem", fontWeight: 700, margin: 0 }}>{plan.name}</h3>
                {plan.highlight && (
                  <span style={{
                    background: "linear-gradient(135deg,#7c3aed,#a855f7)", color: "#fff",
                    padding: "0.25rem 0.75rem", borderRadius: 50, fontSize: "0.75rem", fontWeight: 700,
                  }}>Popular</span>
                )}
              </div>
              <p style={{ opacity: 0.7, marginBottom: "1.5rem", fontSize: "0.9rem" }}>{plan.desc}</p>
              <div style={{ display: "flex", alignItems: "baseline", gap: "0.15rem", marginBottom: "2rem" }}>
                <span style={{ fontSize: "3.5rem", fontWeight: 800, lineHeight: 1 }}>{plan.price}</span>
                <span style={{ opacity: 0.6, fontSize: "1rem" }}>{plan.period}</span>
              </div>
              <Link to="/register" style={{
                display: "block", textAlign: "center", padding: "0.9rem",
                background: plan.highlight ? "linear-gradient(135deg,#7c3aed,#a855f7)" : "#0f172a",
                color: "#fff",
                borderRadius: 12, fontWeight: 700, textDecoration: "none", marginBottom: "2rem",
                fontSize: "0.95rem",
                boxShadow: plan.highlight ? "0 8px 25px rgba(124,58,237,0.35)" : "none",
                transition: "transform 0.2s",
              }}>
                {plan.cta}
              </Link>
              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                {plan.features.map((f, fi) => (
                  <motion.li
                    key={f}
                    initial={{ opacity: 0, x: -12 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.3 + fi * 0.06, duration: 0.35 }}
                    style={{ display: "flex", alignItems: "center", gap: "0.75rem", fontSize: "0.9rem" }}
                  >
                    <span style={{
                      width: 22, height: 22, borderRadius: "50%",
                      background: plan.highlight ? "linear-gradient(135deg,rgba(124,58,237,0.25),rgba(168,85,247,0.2))" : "rgba(124,58,237,0.08)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: "0.65rem", color: plan.highlight ? "#c084fc" : "#7c3aed", fontWeight: 700, flexShrink: 0,
                    }}>✓</span>
                    <span style={{ opacity: 0.85 }}>{f}</span>
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
