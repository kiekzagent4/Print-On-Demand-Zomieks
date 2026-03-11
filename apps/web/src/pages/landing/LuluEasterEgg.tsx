import { motion, AnimatePresence } from "framer-motion";

interface LuluEasterEggProps {
  show: boolean;
  onClose: () => void;
}

export function LuluEasterEgg({ show, onClose }: LuluEasterEggProps) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="lulu-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={onClose}
          style={{
            position: "fixed", inset: 0, zIndex: 9999,
            background: "rgba(15,10,30,0.75)",
            backdropFilter: "blur(8px)",
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: "1.5rem",
          }}
        >
          {/* Floating hearts in background */}
          {["💕","💜","🩷","💖","💗","❤️","🩵","💝"].map((h, i) => (
            <span key={i} style={{
              position: "fixed",
              left: `${10 + i * 11}%`,
              bottom: "10%",
              fontSize: `${1.2 + (i % 3) * 0.5}rem`,
              animation: `lulu${i % 3 === 0 ? "Float" : i % 3 === 1 ? "Float2" : "Float3"} ${2.4 + i * 0.35}s ease-out ${i * 0.2}s infinite`,
              pointerEvents: "none",
              userSelect: "none",
            }}>{h}</span>
          ))}

          <motion.div
            initial={{ scale: 0.6, opacity: 0, y: 40 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.7, opacity: 0, y: 20 }}
            transition={{ type: "spring", stiffness: 300, damping: 22 }}
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "linear-gradient(135deg,#1e0a3c,#2d0f5e,#1a0a2e)",
              border: "1px solid rgba(196,132,252,0.35)",
              borderRadius: 24,
              padding: "2.5rem 2rem",
              maxWidth: 420,
              width: "100%",
              textAlign: "center",
              boxShadow: "0 0 60px rgba(124,58,237,0.4), 0 0 120px rgba(236,72,153,0.15), inset 0 1px 0 rgba(255,255,255,0.08)",
              position: "relative",
              overflow: "hidden",
            }}
          >
            {/* Corner sparkles */}
            {[["3%","5%"],["92%","5%"],["3%","92%"],["92%","92%"]].map(([l,t], i) => (
              <span key={i} style={{
                position: "absolute", left: l, top: t, fontSize: "0.9rem",
                animation: `luluSparkle ${1.4 + i * 0.3}s ease-in-out ${i * 0.25}s infinite`,
                pointerEvents: "none",
              }}>✨</span>
            ))}

            {/* Big animated heart */}
            <div style={{
              fontSize: "3.8rem",
              animation: "luluHeartBeat 1.4s ease-in-out infinite",
              marginBottom: "0.5rem",
              lineHeight: 1,
            }}>💜</div>

            {/* Title */}
            <h2 style={{
              fontSize: "1.6rem",
              fontWeight: 800,
              color: "#f5f0ff",
              margin: "0.5rem 0 0.25rem",
              letterSpacing: "-0.02em",
              background: "linear-gradient(135deg,#e9d5ff,#f9a8d4,#e9d5ff)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}>Hi Lulu! 🐾</h2>

            {/* Subtitle */}
            <p style={{
              color: "#c084fc",
              fontSize: "0.8rem",
              fontWeight: 600,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              margin: "0 0 1.25rem",
            }}>⚖️ Attorney at Cuteness ⚖️</p>

            {/* Message */}
            <div style={{
              background: "rgba(196,132,252,0.08)",
              border: "1px solid rgba(196,132,252,0.18)",
              borderRadius: 14,
              padding: "1rem 1.25rem",
              marginBottom: "1.25rem",
            }}>
              <p style={{ color: "#e9d5ff", fontSize: "0.95rem", lineHeight: 1.65, margin: 0 }}>
                You found it! 🥺💕<br />
                <span style={{ color: "#f9a8d4" }}>This little heart was coded</span><br />
                with <em>you</em> in mind — the most brilliant,
                adorable lawyer I know.{" "}
                <span style={{ color: "#c084fc" }}>May your objections always be sustained</span>{" "}
                and your coffee always be hot. ☕
              </p>
            </div>

            {/* Law joke */}
            <div style={{
              background: "rgba(249,168,212,0.07)",
              border: "1px solid rgba(249,168,212,0.18)",
              borderRadius: 12,
              padding: "0.75rem 1rem",
              marginBottom: "1.5rem",
            }}>
              <p style={{ color: "#f9a8d4", fontSize: "0.82rem", margin: 0, lineHeight: 1.5 }}>
                💼 <em>"Counsel for the defence rests — in your arms."</em>
              </p>
            </div>

            {/* Hearts row */}
            <div style={{ fontSize: "1.4rem", marginBottom: "1.5rem", letterSpacing: "0.15em" }}>
              💜🩷💜🩷💜
            </div>

            {/* Close button */}
            <button
              onClick={onClose}
              style={{
                background: "linear-gradient(135deg,#7c3aed,#c084fc)",
                color: "#fff",
                border: "none",
                borderRadius: 50,
                padding: "0.65rem 2rem",
                fontWeight: 700,
                fontSize: "0.9rem",
                cursor: "pointer",
                boxShadow: "0 4px 20px rgba(124,58,237,0.45)",
                transition: "transform 0.15s, box-shadow 0.15s",
                letterSpacing: "0.02em",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = "scale(1.06)";
                e.currentTarget.style.boxShadow = "0 6px 28px rgba(124,58,237,0.65)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = "scale(1)";
                e.currentTarget.style.boxShadow = "0 4px 20px rgba(124,58,237,0.45)";
              }}
            >
              Close 💕
            </button>

            {/* Footer note */}
            <p style={{ color: "rgba(196,132,252,0.45)", fontSize: "0.7rem", marginTop: "1rem", marginBottom: 0 }}>
              made with love · from your favourite dev 🐾
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
