/* ------------------------------------------------------------------ *
 *  FaqSection — Expandable FAQ accordion for the landing page          *
 * ------------------------------------------------------------------ */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { fadeUp, FAQ_ITEMS } from "./shared";

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <section
      id="faq"
      style={{
        padding: "clamp(3rem, 8vw, 6rem) clamp(1rem, 4vw, 2rem)",
        maxWidth: 800,
        margin: "0 auto",
      }}
    >
      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.2 }}
        variants={fadeUp}
        style={{ textAlign: "center", marginBottom: "3rem" }}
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
          Frequently Asked Questions
        </h2>
        <p style={{ color: "#64748b", fontSize: "clamp(0.95rem, 2vw, 1.1rem)", maxWidth: 500, margin: "0 auto" }}>
          Everything you need to know before you start selling.
        </p>
      </motion.div>

      <div style={{ display: "flex", flexDirection: "column" }}>
        {FAQ_ITEMS.map((item, i) => {
          const isOpen = openIndex === i;
          return (
            <motion.div
              key={i}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              variants={fadeUp}
              custom={i}
              style={{
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <button
                type="button"
                onClick={() => setOpenIndex(isOpen ? null : i)}
                style={{
                  width: "100%",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "1.25rem 0",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  textAlign: "left",
                  gap: "1rem",
                }}
              >
                <span
                  style={{
                    fontSize: "clamp(0.95rem, 2vw, 1.1rem)",
                    fontWeight: 600,
                    color: "#1e293b",
                    lineHeight: 1.4,
                  }}
                >
                  {item.q}
                </span>
                <span
                  style={{
                    fontSize: "1.5rem",
                    color: "#7c3aed",
                    fontWeight: 300,
                    flexShrink: 0,
                    transition: "transform 0.3s ease",
                    transform: isOpen ? "rotate(45deg)" : "rotate(0deg)",
                  }}
                >
                  +
                </span>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    style={{ overflow: "hidden" }}
                  >
                    <p
                      style={{
                        padding: "0 0 1.25rem 0",
                        color: "#64748b",
                        fontSize: "clamp(0.88rem, 1.8vw, 1rem)",
                        lineHeight: 1.7,
                        margin: 0,
                      }}
                    >
                      {item.a}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
