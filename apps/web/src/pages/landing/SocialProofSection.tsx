import { motion } from "framer-motion";
import {
  SOCIAL_PROOF_ITEMS,
  TESTIMONIALS,
  fadeUp,
  stagger,
} from "./shared";

/* ------------------------------------------------------------------ */
/*  SocialProofSection                                                 */
/*  Shows three short testimonial quotes above a subordinate           */
/*  "Built by" persona marquee. The live platform stats tiles          */
/*  (brands launched / t-shirts shipped / paid to creators) were       */
/*  removed — the numbers were placeholders until real volume kicks    */
/*  in, and they read as unearned claims to first-time visitors.       */
/* ------------------------------------------------------------------ */
export function SocialProofSection() {
  // Three short, outcome-shaped testimonial quotes
  const featuredTestimonials = TESTIMONIALS.slice(0, 3);

  return (
    <section
      style={{
        padding: "4rem 1.25rem",
        background: "#f8fafc",
        borderBottom: "1px solid rgba(0,0,0,0.04)",
      }}
    >
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        {/* ─── 3 short proof quotes ─── */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          variants={stagger}
          className="landing-proof-quotes"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0,1fr))",
            gap: "1.25rem",
            marginBottom: "2.5rem",
          }}
        >
          {featuredTestimonials.map((t) => (
            <motion.figure
              key={t.name}
              variants={fadeUp}
              style={{
                background: "#fff",
                borderRadius: 16,
                padding: "1.5rem",
                margin: 0,
                border: "1px solid rgba(15,23,42,0.05)",
                boxShadow: "0 6px 20px rgba(15,23,42,0.04)",
                display: "flex",
                flexDirection: "column",
                gap: "0.85rem",
              }}
            >
              <div aria-label={`${t.stars} out of 5 stars`} style={{ color: "#f59e0b", fontSize: "0.95rem", letterSpacing: "0.1em" }}>
                {"★".repeat(t.stars)}
              </div>
              <blockquote
                style={{
                  margin: 0,
                  color: "#0f172a",
                  fontSize: "0.98rem",
                  lineHeight: 1.55,
                  fontWeight: 500,
                }}
              >
                “{t.text}”
              </blockquote>
              <figcaption
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.65rem",
                  marginTop: "auto",
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: "50%",
                    background: t.color,
                    color: "#fff",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 700,
                    fontSize: "0.85rem",
                  }}
                >
                  {t.avatar}
                </span>
                <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.2 }}>
                  <span style={{ fontWeight: 700, color: "#0f172a", fontSize: "0.9rem" }}>{t.name}</span>
                  <span style={{ color: "#64748b", fontSize: "0.8rem" }}>{t.role}</span>
                </span>
              </figcaption>
            </motion.figure>
          ))}
        </motion.div>

        {/* ─── Subordinate "who builds with us" persona strip (kept, but quieter) ─── */}
        <div style={{ overflow: "hidden" }}>
          <div
            style={{
              fontSize: "0.7rem",
              fontWeight: 700,
              color: "#94a3b8",
              textTransform: "uppercase",
              letterSpacing: "0.12em",
              textAlign: "center",
              marginBottom: "0.85rem",
            }}
          >
            Built by
          </div>
          <div style={{ display: "flex", animation: "marquee 35s linear infinite", width: "max-content" }}>
            {[...SOCIAL_PROOF_ITEMS, ...SOCIAL_PROOF_ITEMS].map((item, i) => (
              <div
                key={i}
                style={{
                  padding: "0.4rem 1.25rem",
                  margin: "0 0.4rem",
                  background: "#fff",
                  borderRadius: 50,
                  border: "1px solid rgba(0,0,0,0.05)",
                  fontSize: "0.8rem",
                  fontWeight: 600,
                  color: "#64748b",
                  whiteSpace: "nowrap",
                }}
              >
                {item}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
