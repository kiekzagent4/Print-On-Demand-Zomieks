import { useState, useEffect } from "react";

type ConversionBarProps = {
  text: string;
  countdownEndDate?: string;
  primaryColor: string;
};

export function ConversionBar({ text, countdownEndDate, primaryColor }: ConversionBarProps) {
  const [visible, setVisible] = useState(true);
  const [viewers] = useState(() => Math.floor(Math.random() * 20) + 5);
  const [timeLeft, setTimeLeft] = useState("");

  useEffect(() => {
    if (!countdownEndDate) return;
    const update = () => {
      const diff = new Date(countdownEndDate).getTime() - Date.now();
      if (diff <= 0) { setTimeLeft("Ended"); return; }
      const h = Math.floor(diff / (1000 * 60 * 60));
      const m = Math.floor((diff / (1000 * 60)) % 60);
      const s = Math.floor((diff / 1000) % 60);
      setTimeLeft(`${h}h ${m}m ${s}s`);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [countdownEndDate]);

  if (!visible) return null;

  return (
    <div style={{
      position: "sticky",
      top: 0,
      zIndex: 100,
      background: primaryColor,
      color: "#fff",
      padding: "0.5rem 1.5rem",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      gap: "2rem",
      fontSize: "0.85rem",
      fontWeight: 600,
      flexWrap: "wrap",
    }}>
      <span style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#4ade80", animation: "pulse-dot 2s infinite" }} />
        {viewers} people viewing now
      </span>
      <span>{text}</span>
      {timeLeft && <span>Ends in: {timeLeft}</span>}
      <button
        type="button"
        onClick={() => setVisible(false)}
        style={{ background: "transparent", border: "none", color: "rgba(255,255,255,0.7)", cursor: "pointer", fontSize: "1rem", padding: "0 0.25rem" }}
      >
        ✕
      </button>
      <style>{`
        @keyframes pulse-dot {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
      `}</style>
    </div>
  );
}
