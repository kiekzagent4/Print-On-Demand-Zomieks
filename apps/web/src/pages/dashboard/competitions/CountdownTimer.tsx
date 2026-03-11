import { motion } from "framer-motion";
import type { TimeLeft } from "./types";

export function CountdownTimer({ timeLeft }: { timeLeft: TimeLeft }) {
  const isEnded = timeLeft.totalMs <= 0;
  const isLastHour = timeLeft.totalMs > 0 && timeLeft.totalMs < 3600000;
  const isLast24h = timeLeft.totalMs > 0 && timeLeft.totalMs < 86400000 && !isLastHour;

  const timerColor = isLastHour ? "#ef4444" : isLast24h ? "#f97316" : "#7c3aed";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
      style={{
        background: isEnded
          ? "linear-gradient(135deg, #dc2626, #991b1b)"
          : isLastHour
            ? "linear-gradient(135deg, #7f1d1d, #dc2626)"
            : isLast24h
              ? "linear-gradient(135deg, #78350f, #f97316)"
              : "linear-gradient(135deg, #1e1b4b, #312e81)",
        borderRadius: 16,
        padding: "32px 24px",
        margin: "24px 0",
        textAlign: "center",
        animation: isLastHour
          ? "pulseRed 0.5s ease infinite"
          : isLast24h
            ? "pulseOrange 2s ease infinite"
            : undefined,
      }}
      role="timer"
      aria-label="Competition countdown"
    >
      {isLastHour && !isEnded && (
        <motion.div
          animate={{ scale: [1, 1.05, 1] }}
          transition={{ repeat: Infinity, duration: 0.6 }}
          style={{
            background: "rgba(255,0,0,0.3)",
            border: "1px solid #ef4444",
            borderRadius: 8,
            padding: "8px 16px",
            display: "inline-block",
            marginBottom: 16,
            color: "#fca5a5",
            fontWeight: 700,
            fontSize: 16,
          }}
        >
          FINAL HOUR! Don't miss out!
        </motion.div>
      )}

      {isLast24h && (
        <div style={{ color: "#fed7aa", fontWeight: 600, marginBottom: 12, fontSize: 15 }}>
          Less than 24 hours remaining!
        </div>
      )}

      {isEnded ? (
        <div style={{ fontSize: 36, fontWeight: 800, color: "#fff" }}>Time's Up!</div>
      ) : (
        <>
          <div
            style={{
              color: "rgba(255,255,255,0.6)",
              fontSize: 13,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: 2,
              marginBottom: 16,
            }}
          >
            Competition Ends In
          </div>

          <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
            {([
              ["days", timeLeft.days],
              ["hours", timeLeft.hours],
              ["minutes", timeLeft.minutes],
              ["seconds", timeLeft.seconds],
            ] as const).map(([label, value], idx) => (
              <div key={label} style={{ textAlign: "center" }}>
                {idx > 0 && (
                  <span
                    style={{
                      color: timerColor,
                      fontSize: "clamp(24px, 4vw, 36px)",
                      fontWeight: 700,
                      position: "relative",
                      top: -18,
                      marginRight: 4,
                    }}
                  >
                    :
                  </span>
                )}
                <div
                  style={{
                    display: "inline-block",
                    background: "rgba(0,0,0,0.4)",
                    borderRadius: 12,
                    padding: "12px 18px",
                    minWidth: 70,
                    border: `2px solid ${timerColor}40`,
                    animation: isLastHour ? "pulseRed 0.5s ease infinite" : undefined,
                  }}
                >
                  <div
                    style={{
                      fontSize: "clamp(28px, 4vw, 40px)",
                      fontWeight: 800,
                      color: timerColor === "#7c3aed" ? "#fff" : timerColor,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {String(value).padStart(2, "0")}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: "rgba(255,255,255,0.5)",
                      textTransform: "uppercase",
                      letterSpacing: 1,
                      marginTop: 4,
                    }}
                  >
                    {label}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </motion.div>
  );
}
