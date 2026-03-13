import { motion } from "framer-motion";
import type { RecentEntrant } from "./types";
import { useCountUp } from "./hooks";
import { anonymizeName } from "./helpers";

export function SocialProofCounter({
  entrantCount,
  recentEntrants,
}: {
  entrantCount: number;
  recentEntrants: RecentEntrant[];
}) {
  const animatedCount = useCountUp(entrantCount);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.5 }}
      style={{
        background: "linear-gradient(135deg, #fef3c7, #fde68a)",
        borderRadius: 16,
        padding: "24px 24px 16px",
        margin: "24px 0",
        textAlign: "center",
        overflow: "hidden",
      }}
    >
      <div style={{ fontSize: "clamp(24px, 4vw, 32px)", fontWeight: 800, color: "#92400e" }}>
        {animatedCount} sellers have entered!
      </div>

      {recentEntrants.length > 0 && (
        <div style={{ marginTop: 16, overflow: "hidden", height: 28, position: "relative" }}>
          <div
            style={{
              display: "flex",
              gap: 32,
              whiteSpace: "nowrap",
              animation: `marquee ${Math.max(10, recentEntrants.length * 3)}s linear infinite`,
            }}
          >
            {[...recentEntrants, ...recentEntrants].map((e, i) => (
              <span key={i} style={{ fontSize: 14, color: "#78350f", fontWeight: 500 }}>
                {anonymizeName(e.name)} just joined!
              </span>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
