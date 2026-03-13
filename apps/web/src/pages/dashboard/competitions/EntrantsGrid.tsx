import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { Entrant } from "./types";
import { pastelColor, initials, formatDate, anonymizeName } from "./helpers";

export function EntrantsGrid({ entrants }: { entrants: Entrant[] }) {
  const [showAll, setShowAll] = useState(false);
  if (entrants.length === 0) return null;

  const display = showAll ? entrants : entrants.slice(0, 20);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.65 }}
      style={{ margin: "24px 0" }}
    >
      <h2 style={{ margin: "0 0 16px", fontSize: 22, fontWeight: 700 }}>
        Who's Competing?
      </h2>

      <motion.div
        initial="hidden"
        animate="visible"
        variants={{
          hidden: {},
          visible: { transition: { staggerChildren: 0.05 } },
        }}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
          gap: 16,
        }}
      >
        <AnimatePresence>
          {display.map((e) => (
            <motion.div
              key={e.seller_id}
              variants={{
                hidden: { opacity: 0, scale: 0.8 },
                visible: { opacity: 1, scale: 1 },
              }}
              layout
              style={{
                background: "#fff",
                borderRadius: 14,
                padding: 20,
                boxShadow: "0 2px 12px rgba(0,0,0,0.05)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                border: e.is_qualified ? "2px solid #10b981" : "1px solid #f3f4f6",
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: "50%",
                  background: pastelColor(e.name),
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 18,
                  fontWeight: 700,
                  color: "#374151",
                  marginBottom: 10,
                }}
              >
                {initials(e.name)}
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, color: "#111827", marginBottom: 4 }}>
                {anonymizeName(e.name)}
              </div>
              <div style={{ fontSize: 12, color: "#9ca3af", marginBottom: 8 }}>
                Joined {formatDate(e.entered_at)}
              </div>
              {e.is_qualified && (
                <span
                  style={{
                    background: "linear-gradient(135deg, #10b981, #059669)",
                    color: "#fff",
                    padding: "3px 10px",
                    borderRadius: 20,
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                >
                  Qualified
                </span>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>

      {entrants.length > 20 && !showAll && (
        <div style={{ textAlign: "center", marginTop: 20 }}>
          <button
            onClick={() => setShowAll(true)}
            style={{
              background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
              color: "#fff",
              border: "none",
              borderRadius: 10,
              padding: "10px 28px",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Show All ({entrants.length} entrants)
          </button>
        </div>
      )}
    </motion.div>
  );
}
