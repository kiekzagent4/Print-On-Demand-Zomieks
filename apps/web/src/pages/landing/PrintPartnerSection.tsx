import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { fadeUp, stagger, scaleIn } from "./shared";

const PARTNER_BENEFITS = [
  {
    icon: "💰",
    title: "Set Your Own Prices",
    text: "You decide what to charge for printing and shipping. No platform markup on your rates.",
    color: "#10b981",
  },
  {
    icon: "📦",
    title: "Orders Come To You",
    text: "Sellers choose you as their printer. Orders auto-assign to you the moment payment clears.",
    color: "#7c3aed",
  },
  {
    icon: "📊",
    title: "Your Own Dashboard",
    text: "Track orders, manage shipping, view finances, and monitor analytics — all in one place.",
    color: "#2563eb",
  },
  {
    icon: "🤖",
    title: "AI-Powered Tools",
    text: "Generate mockups with AI, upload unlimited views, set safezones — professional product setup made easy.",
    color: "#f59e0b",
  },
];

export function PrintPartnerSection() {
  const navigate = useNavigate();

  return (
    <section
      id="print-partners"
      style={{
        padding: "clamp(4rem, 8vw, 7rem) clamp(1rem, 4vw, 2rem)",
        background: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #312e81 100%)",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Decorative gradient orbs */}
      <div style={{
        position: "absolute", top: "-20%", right: "-10%",
        width: 500, height: 500, borderRadius: "50%",
        background: "radial-gradient(circle, rgba(124,58,237,0.15) 0%, transparent 70%)",
        pointerEvents: "none",
      }} />
      <div style={{
        position: "absolute", bottom: "-15%", left: "-10%",
        width: 400, height: 400, borderRadius: "50%",
        background: "radial-gradient(circle, rgba(99,102,241,0.12) 0%, transparent 70%)",
        pointerEvents: "none",
      }} />

      <div style={{ maxWidth: 1100, margin: "0 auto", position: "relative", zIndex: 1 }}>

        {/* Badge */}
        <motion.div
          initial="hidden" whileInView="visible" viewport={{ once: true }}
          variants={fadeUp}
          style={{ textAlign: "center", marginBottom: "1.5rem" }}
        >
          <span style={{
            display: "inline-block",
            padding: "6px 18px", borderRadius: 50,
            background: "rgba(124,58,237,0.2)", color: "#a78bfa",
            fontSize: "0.82rem", fontWeight: 600, letterSpacing: "0.03em",
            border: "1px solid rgba(124,58,237,0.3)",
          }}>
            FOR PRINTING BUSINESSES
          </span>
        </motion.div>

        {/* Heading */}
        <motion.div
          initial="hidden" whileInView="visible" viewport={{ once: true }}
          variants={fadeUp}
          style={{ textAlign: "center", marginBottom: "3.5rem" }}
        >
          <h2 style={{
            fontSize: "clamp(2rem, 4vw, 3.2rem)", fontWeight: 900,
            color: "#ffffff", lineHeight: 1.15, margin: "0 0 1rem",
          }}>
            Own a Printing Business?{" "}
            <span style={{
              background: "linear-gradient(135deg, #a78bfa, #7c3aed, #ec4899)",
              backgroundSize: "200% 200%",
              animation: "gradientShift 4s ease infinite",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}>
              Join Zomieks
            </span>
          </h2>
          <p style={{
            fontSize: "clamp(1rem, 1.6vw, 1.2rem)", color: "#94a3b8",
            maxWidth: 650, margin: "0 auto", lineHeight: 1.6,
          }}>
            Register as a printing partner. Set your own prices, receive orders automatically from sellers across South Africa, and grow your business with zero marketing spend.
          </p>
        </motion.div>

        {/* Benefit Cards */}
        <motion.div
          initial="hidden" whileInView="visible" viewport={{ once: true }}
          variants={stagger}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
            gap: "1.25rem",
            marginBottom: "3rem",
          }}
        >
          {PARTNER_BENEFITS.map((b) => (
            <motion.div
              key={b.title}
              variants={scaleIn}
              style={{
                padding: "1.5rem",
                borderRadius: 16,
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(255,255,255,0.08)",
                backdropFilter: "blur(12px)",
                transition: "all 0.3s ease",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "rgba(255,255,255,0.08)";
                e.currentTarget.style.borderColor = `${b.color}55`;
                e.currentTarget.style.transform = "translateY(-4px)";
                e.currentTarget.style.boxShadow = `0 12px 30px ${b.color}20`;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "rgba(255,255,255,0.05)";
                e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)";
                e.currentTarget.style.transform = "translateY(0)";
                e.currentTarget.style.boxShadow = "none";
              }}
            >
              <div style={{
                width: 48, height: 48, borderRadius: 12,
                background: `${b.color}20`, display: "flex", alignItems: "center",
                justifyContent: "center", fontSize: "1.5rem", marginBottom: "1rem",
              }}>
                {b.icon}
              </div>
              <h3 style={{ fontSize: "1.05rem", fontWeight: 700, color: "#f1f5f9", margin: "0 0 0.5rem" }}>
                {b.title}
              </h3>
              <p style={{ fontSize: "0.88rem", color: "#94a3b8", lineHeight: 1.5, margin: 0 }}>
                {b.text}
              </p>
            </motion.div>
          ))}
        </motion.div>

        {/* CTAs */}
        <motion.div
          initial="hidden" whileInView="visible" viewport={{ once: true }}
          variants={fadeUp}
          style={{
            display: "flex", flexWrap: "wrap", gap: "1rem",
            justifyContent: "center", alignItems: "center",
          }}
        >
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => navigate("/partner/register")}
            style={{
              padding: "1rem 2.5rem", borderRadius: 14,
              background: "linear-gradient(135deg, #7c3aed, #a855f7)",
              color: "white", fontWeight: 700, fontSize: "1.05rem",
              border: "none", cursor: "pointer",
              boxShadow: "0 8px 30px rgba(124,58,237,0.4)",
              transition: "box-shadow 0.3s",
            }}
          >
            Register as a Print Partner
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => navigate("/partner/login")}
            style={{
              padding: "1rem 2rem", borderRadius: 14,
              background: "transparent",
              color: "#a78bfa", fontWeight: 600, fontSize: "0.95rem",
              border: "1.5px solid rgba(167,139,250,0.3)",
              cursor: "pointer", transition: "all 0.2s",
            }}
          >
            Already a partner? Sign in
          </motion.button>
        </motion.div>

        {/* Trust line */}
        <motion.p
          initial="hidden" whileInView="visible" viewport={{ once: true }}
          variants={fadeUp}
          style={{
            textAlign: "center", marginTop: "2rem",
            fontSize: "0.82rem", color: "#64748b",
          }}
        >
          Free to join &middot; No monthly fees &middot; Get paid per order
        </motion.p>
      </div>
    </section>
  );
}
