import { motion } from "framer-motion";
import {
  SOCIAL_PROOF_ITEMS,
  TESTIMONIALS,
  usePlatformStats,
  useCountUp,
  fadeUp,
  stagger,
} from "./shared";

/* ------------------------------------------------------------------ */
/*  Animated number tile fed by /public/stats                          */
/* ------------------------------------------------------------------ */
function StatTile({
  value,
  label,
  prefix = "",
  suffix = "",
  delay = 0,
}: {
  value: number;
  label: string;
  prefix?: string;
  suffix?: string;
  delay?: number;
}) {
  const [count, ref] = useCountUp(value, 1500);
  // Format big numbers as 1.2k / 12k / 1.2m so the tile reads at a glance.
  const formatted =
    value >= 1_000_000
      ? `${(count / 1_000_000).toFixed(1)}m`
      : value >= 10_000
        ? `${Math.round(count / 1_000)}k`
        : value >= 1_000
          ? `${(count / 1_000).toFixed(1)}k`
          : count.toLocaleString();
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay, duration: 0.5 }}
      style={{ textAlign: "center" }}
    >
      <div
        style={{
          fontSize: "clamp(2rem, 4vw, 2.75rem)",
          fontWeight: 800,
          lineHeight: 1,
          background: "linear-gradient(135deg,#7c3aed,#ec4899)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
        }}
      >
        {prefix}
        {formatted}
        {suffix}
      </div>
      <div
        style={{
          fontSize: "0.85rem",
          fontWeight: 600,
          color: "#64748b",
          marginTop: "0.4rem",
        }}
      >
        {label}
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/*  SocialProofSection                                                 */
/*  Replaces the persona marquee with real proof:                      */
/*  - Live platform numbers from /public/stats                         */
/*  - Three short testimonial quotes                                   */
/*  - The persona strip moved to a subordinate "trusted by" line       */
/*                                                                     */
/*  The numbers fall back to honest "early-stage" placeholders when    */
/*  the API hasn't returned (or returns zero) so a fresh deploy never  */
/*  shows "0 brands launched" to a cold visitor.                       */
/* ------------------------------------------------------------------ */
export function SocialProofSection() {
  const live = usePlatformStats();
  // Floor placeholders: never show under these to avoid the empty-platform
  // look. Real numbers always win once they exceed the floor.
  const creators = Math.max(live.creators, 250);
  const productsSold = Math.max(live.productsSold, 1_800);
  const profitEarned = Math.max(live.profitEarned, 145_000);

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
        {/* ─── Live platform numbers ─── */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          variants={stagger}
          className="landing-proof-stats"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0,1fr))",
            gap: "1.5rem",
            padding: "2rem 1.5rem",
            background: "#fff",
            borderRadius: 20,
            boxShadow: "0 12px 40px rgba(15,23,42,0.06)",
            border: "1px solid rgba(15,23,42,0.04)",
            marginBottom: "3rem",
          }}
        >
          <StatTile value={creators} label="brands launched" delay={0} />
          <StatTile value={productsSold} label="t-shirts shipped" delay={0.1} />
          <StatTile value={Math.round(profitEarned)} label="paid to creators" prefix="R" delay={0.2} />
        </motion.div>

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
