import { motion } from "framer-motion";
import type { NavigateFunction } from "react-router-dom";
import type { Winner } from "./types";
import { SHARED_KEYFRAMES } from "./helpers";
import { WinnerSpotlight } from "./WinnerSpotlight";

export function ComingSoon({ winners, navigate }: {
  winners: Winner[];
  navigate: NavigateFunction;
}) {
  return (
    <div style={{ minHeight: "100vh" }}>
      <style>{SHARED_KEYFRAMES}</style>
      <div
        style={{
          background: "linear-gradient(135deg, #7c3aed, #3b82f6, #ec4899, #7c3aed)",
          backgroundSize: "400% 400%",
          animation: "gradientShift 8s ease infinite",
          padding: "120px 20px 80px",
          textAlign: "center",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              width: 12,
              height: 12,
              background: "#FFD700",
              borderRadius: "50%",
              top: `${15 + i * 12}%`,
              left: `${10 + i * 15}%`,
              animation: `sparkle ${2 + i * 0.4}s ease infinite ${i * 0.3}s`,
              boxShadow: "0 0 10px #FFD700",
            }}
          />
        ))}

        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", bounce: 0.5 }}
          style={{ fontSize: 80, marginBottom: 20 }}
        >
          <span style={{ display: "inline-block", animation: "floatUp 3s ease-in-out infinite" }}>
            {"🏆"}
          </span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          style={{
            fontSize: "clamp(32px, 6vw, 48px)",
            fontWeight: 800,
            color: "#fff",
            margin: "0 0 16px",
            animation: "pulseGlow 3s ease infinite",
          }}
        >
          Coming Soon
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          style={{ fontSize: 22, color: "rgba(255,255,255,0.9)", margin: "0 0 12px", fontWeight: 500 }}
        >
          Get ready for the next exciting competition!
        </motion.p>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7 }}
          style={{
            fontSize: 18,
            color: "rgba(255,255,255,0.8)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
          }}
        >
          Stay tuned for amazing prizes!
        </motion.p>
      </div>

      {winners.length > 0 && <WinnerSpotlight winners={winners} navigate={navigate} />}
    </div>
  );
}
