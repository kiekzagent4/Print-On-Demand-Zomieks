import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../lib/api";

interface ActiveCompetition {
  id: string;
  title: string;
  prize_1st: number;
  prize_2nd: number;
  prize_3rd: number;
  currency: string;
  end_date: string;
  entrantCount: number;
}

function useCountdown(endDate: string) {
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  useEffect(() => {
    const tick = () => {
      const diff = Math.max(0, new Date(endDate).getTime() - Date.now());
      setTimeLeft({
        days: Math.floor(diff / 86400000),
        hours: Math.floor((diff % 86400000) / 3600000),
        minutes: Math.floor((diff % 3600000) / 60000),
        seconds: Math.floor((diff % 60000) / 1000),
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endDate]);
  return timeLeft;
}

const STORAGE_KEY = "competition-modal-dismissed";

export function CompetitionModal() {
  const [comp, setComp] = useState<ActiveCompetition | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (sessionStorage.getItem(STORAGE_KEY)) return;
    fetch(`${API_BASE}/competitions/active`)
      .then((r) => r.json())
      .then((d) => {
        if (d.competition) {
          setComp({ ...d.competition, entrantCount: d.entrantCount });
          setIsOpen(true);
        }
      })
      .catch(() => {});
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    sessionStorage.setItem(STORAGE_KEY, "1");
  }, []);

  const handleEnter = useCallback(() => {
    close();
    const token = localStorage.getItem("zomieks_token");
    if (token) {
      navigate("/dashboard/competitions");
    } else {
      navigate("/register?redirect=/dashboard/competitions");
    }
  }, [close, navigate]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isOpen, close]);

  const timeLeft = useCountdown(comp?.end_date || new Date().toISOString());

  return (
    <AnimatePresence>
      {isOpen && comp && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.6)",
              zIndex: 10001,
              backdropFilter: "blur(6px)",
            }}
          />
          <div
            style={{
              position: "fixed",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 10002,
              pointerEvents: "none",
            }}
          >
          <motion.div
            initial={{ opacity: 0, scale: 0.85, y: 40 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 40 }}
            transition={{ type: "spring", stiffness: 350, damping: 28 }}
            style={{
              position: "relative",
              width: 440,
              maxWidth: "92vw",
              pointerEvents: "auto",
              background: "linear-gradient(145deg, #1a0533 0%, #2d1b69 40%, #4a1a8a 100%)",
              borderRadius: 20,
              padding: "2rem",
              boxShadow: "0 0 60px rgba(123,44,191,0.4), 0 24px 48px rgba(0,0,0,0.3)",
              zIndex: 10002,
              textAlign: "center",
              border: "2px solid rgba(255,215,0,0.4)",
              overflow: "hidden",
            }}
          >
            {/* Sparkle decorations */}
            <div
              style={{
                position: "absolute",
                top: -20,
                right: -20,
                width: 100,
                height: 100,
                background: "radial-gradient(circle, rgba(255,215,0,0.3) 0%, transparent 70%)",
                borderRadius: "50%",
                pointerEvents: "none",
              }}
            />
            <div
              style={{
                position: "absolute",
                bottom: -30,
                left: -30,
                width: 120,
                height: 120,
                background: "radial-gradient(circle, rgba(168,85,247,0.3) 0%, transparent 70%)",
                borderRadius: "50%",
                pointerEvents: "none",
              }}
            />

            {/* Close button */}
            <button
              type="button"
              onClick={close}
              style={{
                position: "absolute",
                top: 12,
                right: 12,
                background: "rgba(255,255,255,0.1)",
                border: "none",
                width: 30,
                height: 30,
                borderRadius: 8,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "rgba(255,255,255,0.6)",
              }}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>

            {/* Trophy */}
            <div style={{ fontSize: 48, marginBottom: 8 }}>🏆</div>

            {/* Title */}
            <h2
              style={{
                margin: "0 0 4px",
                fontSize: "1.6rem",
                fontWeight: 800,
                background: "linear-gradient(135deg, #FFD700, #FFA500)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                letterSpacing: "-0.02em",
              }}
            >
              WIN R{comp.prize_1st.toLocaleString()}!
            </h2>

            <p
              style={{
                margin: "0 0 16px",
                color: "rgba(255,255,255,0.8)",
                fontSize: "0.95rem",
              }}
            >
              {comp.title}
            </p>

            {/* Countdown */}
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: 8,
                marginBottom: 20,
              }}
            >
              {[
                { val: timeLeft.days, label: "Days" },
                { val: timeLeft.hours, label: "Hours" },
                { val: timeLeft.minutes, label: "Min" },
                { val: timeLeft.seconds, label: "Sec" },
              ].map((t) => (
                <div key={t.label} style={{ textAlign: "center" }}>
                  <div
                    style={{
                      width: 52,
                      height: 52,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: "rgba(255,255,255,0.1)",
                      borderRadius: 10,
                      fontSize: "1.4rem",
                      fontWeight: 700,
                      color: "#fff",
                      border: "1px solid rgba(255,255,255,0.15)",
                    }}
                  >
                    {String(t.val).padStart(2, "0")}
                  </div>
                  <div
                    style={{
                      fontSize: "0.65rem",
                      color: "rgba(255,255,255,0.5)",
                      marginTop: 4,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                    }}
                  >
                    {t.label}
                  </div>
                </div>
              ))}
            </div>

            {/* Prize tiers */}
            {(comp.prize_2nd > 0 || comp.prize_3rd > 0) && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  gap: 16,
                  marginBottom: 20,
                  fontSize: "0.8rem",
                }}
              >
                <span style={{ color: "#C0C0C0" }}>
                  2nd: R{comp.prize_2nd.toLocaleString()}
                </span>
                {comp.prize_3rd > 0 && (
                  <span style={{ color: "#CD7F32" }}>
                    3rd: R{comp.prize_3rd.toLocaleString()}
                  </span>
                )}
              </div>
            )}

            {/* Entrant count */}
            <p
              style={{
                margin: "0 0 20px",
                fontSize: "0.85rem",
                color: "rgba(255,255,255,0.6)",
              }}
            >
              {comp.entrantCount} sellers already entered!
            </p>

            {/* CTA */}
            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleEnter}
              style={{
                width: "100%",
                padding: "14px 24px",
                background: "linear-gradient(135deg, #FFD700 0%, #FFA500 100%)",
                color: "#1a0533",
                border: "none",
                borderRadius: 12,
                fontSize: "1.05rem",
                fontWeight: 700,
                cursor: "pointer",
                boxShadow: "0 4px 20px rgba(255,215,0,0.4)",
                letterSpacing: "0.01em",
              }}
            >
              Enter Now — It's FREE!
            </motion.button>

            <p
              style={{
                margin: "12px 0 0",
                fontSize: "0.72rem",
                color: "rgba(255,255,255,0.4)",
              }}
            >
              Complete simple tasks to qualify. No purchase required.
            </p>
          </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
