import { useMemo } from "react";
import { motion } from "framer-motion";
import type { Competition, ProgressData } from "./types";

export function HeroSection({
  competition,
  progress,
  entering,
  onEnter,
}: {
  competition: Competition;
  progress: ProgressData | null;
  entering: boolean;
  onEnter: () => void;
}) {
  // Memoize particle positions so they don't jump on every re-render
  const particlePositions = useMemo(
    () => Array.from({ length: 8 }, () => ({
      top: `${Math.floor(Math.random() * 100)}%`,
      left: `${Math.floor(Math.random() * 100)}%`,
    })),
    [],
  );

  const prizeTiers = [
    { place: "1st", label: "Gold", amount: competition.prize_1st, gradient: "linear-gradient(135deg, #FFD700, #FFA500)", border: "#FFD700", shadow: "0 0 30px rgba(255,215,0,0.4)", emoji: "🥇" },
    { place: "2nd", label: "Silver", amount: competition.prize_2nd, gradient: "linear-gradient(135deg, #C0C0C0, #A0A0A0)", border: "#C0C0C0", shadow: "0 0 20px rgba(192,192,192,0.3)", emoji: "🥈" },
    { place: "3rd", label: "Bronze", amount: competition.prize_3rd, gradient: "linear-gradient(135deg, #CD7F32, #B8860B)", border: "#CD7F32", shadow: "0 0 20px rgba(205,127,50,0.3)", emoji: "🥉" },
  ];

  return (
    <div
      className="page-header"
      style={{
        background: "linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #1e1b4b 100%)",
        padding: "48px 24px 40px",
        textAlign: "center",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {particlePositions.map((pos, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            width: 4,
            height: 4,
            borderRadius: "50%",
            background: "rgba(255,215,0,0.3)",
            top: pos.top,
            left: pos.left,
            animation: `pulseRed ${2 + i * 0.5}s ease infinite`,
          }}
        />
      ))}

      <motion.h1
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          fontSize: "clamp(28px, 5vw, 42px)",
          fontWeight: 900,
          margin: "0 0 8px",
          background: "linear-gradient(90deg, #c084fc, #FFD700, #c084fc)",
          backgroundSize: "200% auto",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
          animation: "shimmer 4s linear infinite",
        }}
      >
        {competition.title}
      </motion.h1>

      {competition.description && (
        <p style={{ color: "rgba(255,255,255,0.7)", fontSize: 16, margin: "0 0 32px" }}>
          {competition.description}
        </p>
      )}

      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: 20,
          flexWrap: "wrap",
          marginBottom: 32,
        }}
      >
        {prizeTiers.map((tier) => (
          <motion.div
            key={tier.place}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.2 }}
            style={{
              background: "rgba(255,255,255,0.08)",
              backdropFilter: "blur(10px)",
              border: `2px solid ${tier.border}`,
              borderRadius: 16,
              padding: "24px 32px",
              minWidth: 140,
              boxShadow: tier.shadow,
              position: "relative",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                position: "absolute",
                top: 0, left: 0, right: 0, bottom: 0,
                background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent)",
                backgroundSize: "200% 100%",
                animation: "shimmer 3s linear infinite",
              }}
            />
            <div style={{ fontSize: 32 }}>{tier.emoji}</div>
            <div
              style={{
                fontSize: 14,
                color: "rgba(255,255,255,0.6)",
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: 1,
                marginTop: 4,
              }}
            >
              {tier.label} — {tier.place}
            </div>
            <div
              style={{
                fontSize: "clamp(20px, 3vw, 28px)",
                fontWeight: 800,
                background: tier.gradient,
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                marginTop: 4,
              }}
            >
              R{tier.amount?.toLocaleString()}
            </div>
          </motion.div>
        ))}
      </div>

      {progress && !progress.entered && (
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={onEnter}
          disabled={entering}
          aria-label="Enter the competition"
          style={{
            background: "linear-gradient(135deg, #10b981, #059669)",
            color: "#fff",
            border: "none",
            borderRadius: 12,
            padding: "16px 48px",
            fontSize: 20,
            fontWeight: 700,
            cursor: entering ? "wait" : "pointer",
            animation: "pulseGreen 2s ease infinite",
            opacity: entering ? 0.7 : 1,
          }}
        >
          {entering ? "Entering..." : "Enter Competition"}
        </motion.button>
      )}

      {progress?.entered && (
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            background: "rgba(16,185,129,0.2)",
            border: "1px solid #10b981",
            borderRadius: 8,
            padding: "10px 24px",
            color: "#10b981",
            fontWeight: 600,
          }}
        >
          You're in! — {progress.totalEntries} entr{progress.totalEntries === 1 ? "y" : "ies"}
        </div>
      )}
    </div>
  );
}
