import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { fadeUp, stagger, TESTIMONIALS } from "./shared";

export function TestimonialsSection() {
  const [activeTestimonial, setActiveTestimonial] = useState(0);

  /* Auto-rotate testimonials */
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveTestimonial((prev) => (prev + 1) % TESTIMONIALS.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <section style={{ padding: "6rem 1.5rem", background: "#fff" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger} style={{ textAlign: "center", marginBottom: "4rem" }}>
          <motion.p variants={fadeUp} style={{ fontSize: "0.85rem", fontWeight: 700, color: "#7c3aed", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.75rem" }}>Testimonials</motion.p>
          <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2rem, 4vw, 3rem)", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.02em" }}>
            Loved by creators across SA
          </motion.h2>
        </motion.div>

        {/* Featured testimonial - carousel */}
        <div style={{ maxWidth: 680, margin: "0 auto 3rem", position: "relative", minHeight: 260 }}>
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTestimonial}
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -40 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              style={{
                padding: "2.5rem", borderRadius: 24,
                background: "linear-gradient(135deg, #f8fafc, #faf5ff)",
                border: "1px solid rgba(124,58,237,0.08)",
                boxShadow: "0 8px 32px rgba(0,0,0,0.04)",
                textAlign: "center",
              }}
            >
              {/* Stars */}
              <div style={{ marginBottom: "1rem", display: "flex", justifyContent: "center", gap: "0.2rem" }}>
                {Array.from({ length: TESTIMONIALS[activeTestimonial].stars }).map((_, si) => (
                  <motion.span
                    key={si}
                    initial={{ opacity: 0, scale: 0 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: si * 0.08, duration: 0.3 }}
                    style={{ color: "#fbbf24", fontSize: "1.25rem" }}
                  >★</motion.span>
                ))}
              </div>
              <p style={{ color: "#334155", lineHeight: 1.8, fontSize: "1.15rem", marginBottom: "2rem", fontStyle: "italic", fontWeight: 500 }}>
                "{TESTIMONIALS[activeTestimonial].text}"
              </p>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.75rem" }}>
                <div style={{
                  width: 52, height: 52, borderRadius: "50%",
                  background: `linear-gradient(135deg, ${TESTIMONIALS[activeTestimonial].color}, ${TESTIMONIALS[activeTestimonial].color}80)`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: "#fff", fontWeight: 700, fontSize: "0.9rem",
                  boxShadow: `0 4px 16px ${TESTIMONIALS[activeTestimonial].color}30`,
                  border: "3px solid #fff",
                }}>{TESTIMONIALS[activeTestimonial].avatar}</div>
                <div style={{ textAlign: "left" }}>
                  <div style={{ fontWeight: 700, color: "#0f172a", fontSize: "1rem" }}>{TESTIMONIALS[activeTestimonial].name}</div>
                  <div style={{ color: "#94a3b8", fontSize: "0.85rem" }}>{TESTIMONIALS[activeTestimonial].role}</div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Carousel dots */}
          <div style={{ display: "flex", justifyContent: "center", gap: "0.5rem", marginTop: "1.5rem" }}>
            {TESTIMONIALS.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Go to testimonial ${i + 1}`}
                onClick={() => setActiveTestimonial(i)}
                style={{
                  width: i === activeTestimonial ? 32 : 10,
                  height: 10,
                  borderRadius: 5,
                  border: "none",
                  background: i === activeTestimonial ? "linear-gradient(135deg,#7c3aed,#a855f7)" : "#e2e8f0",
                  cursor: "pointer",
                  transition: "all 0.3s ease",
                  padding: 0,
                }}
              />
            ))}
          </div>
        </div>

        {/* Small testimonial cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "1.25rem" }}>
          {TESTIMONIALS.filter((_, i) => i !== activeTestimonial).slice(0, 3).map((t, i) => (
            <motion.div
              key={t.name}
              initial="hidden" whileInView="visible" viewport={{ once: true }}
              variants={fadeUp}
              transition={{ delay: i * 0.1 }}
              onClick={() => setActiveTestimonial(TESTIMONIALS.indexOf(t))}
              style={{
                padding: "1.25rem 1.5rem", borderRadius: 16, background: "#fafbfc",
                border: "1px solid rgba(0,0,0,0.05)", cursor: "pointer",
                transition: "transform 0.3s, box-shadow 0.3s, border-color 0.3s",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-3px)"; e.currentTarget.style.boxShadow = "0 12px 30px rgba(0,0,0,0.06)"; e.currentTarget.style.borderColor = "rgba(124,58,237,0.15)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = ""; e.currentTarget.style.boxShadow = ""; e.currentTarget.style.borderColor = "rgba(0,0,0,0.05)"; }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "0.75rem" }}>
                <div style={{
                  width: 36, height: 36, borderRadius: "50%",
                  background: `linear-gradient(135deg, ${t.color}, ${t.color}80)`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: "#fff", fontWeight: 700, fontSize: "0.75rem",
                }}>{t.avatar}</div>
                <div>
                  <div style={{ fontWeight: 700, color: "#0f172a", fontSize: "0.85rem" }}>{t.name}</div>
                  <div style={{ color: "#94a3b8", fontSize: "0.75rem" }}>{t.role}</div>
                </div>
                <div style={{ marginLeft: "auto", color: "#fbbf24", fontSize: "0.75rem" }}>★★★★★</div>
              </div>
              <p style={{ color: "#64748b", lineHeight: 1.5, fontSize: "0.85rem", margin: 0 }}>"{t.text}"</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
