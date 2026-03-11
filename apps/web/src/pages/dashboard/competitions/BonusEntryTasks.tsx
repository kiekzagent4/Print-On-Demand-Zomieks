import { motion } from "framer-motion";
import type { NavigateFunction } from "react-router-dom";
import type { ProgressData } from "./types";

export function BonusEntryTasks({
  progress,
  sharingSocial,
  onSocialShare,
  navigate,
}: {
  progress: ProgressData;
  sharingSocial: boolean;
  onSocialShare: () => void;
  navigate: NavigateFunction;
}) {
  const cards = [
    {
      icon: "📱",
      title: "Share on Social Media",
      bonus: "+1 bonus entry",
      done: progress.bonus_social_share,
      action: onSocialShare,
      actionLabel: sharingSocial ? "Sharing..." : "I Shared!",
      actionDisabled: sharingSocial,
    },
    {
      icon: "💰",
      title: "Make a Sale",
      bonus: "+2 bonus entries",
      done: progress.bonus_sale,
      action: null,
      infoText: "Auto-detected when you make a sale",
    },
    {
      icon: "🛡️",
      title: "Complete KYC",
      bonus: "+1 bonus entry",
      done: progress.bonus_kyc,
      action: () => navigate("/dashboard/kyc"),
      actionLabel: "Complete KYC",
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.6 }}
      style={{ margin: "24px 0" }}
    >
      <h2 style={{ margin: "0 0 16px", fontSize: 22, fontWeight: 700 }}>Bonus Entries</h2>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: 16,
        }}
      >
        {cards.map((card) => (
          <motion.div
            key={card.title}
            whileHover={{ y: -4 }}
            style={{
              background: "#fff",
              borderRadius: 16,
              padding: 24,
              boxShadow: "0 4px 24px rgba(0,0,0,0.06)",
              border: card.done ? "2px solid #10b981" : "2px solid #e5e7eb",
            }}
          >
            <div style={{ fontSize: 32, marginBottom: 8 }}>{card.icon}</div>
            <h3 style={{ margin: "0 0 4px", fontSize: 16, fontWeight: 700 }}>{card.title}</h3>
            <div style={{ color: "#7c3aed", fontWeight: 700, fontSize: 14, marginBottom: 12 }}>
              {card.bonus}
            </div>
            {card.done ? (
              <div style={{ color: "#10b981", fontWeight: 600, fontSize: 14 }}>Completed!</div>
            ) : card.action ? (
              <button
                onClick={card.action}
                disabled={card.actionDisabled}
                style={{
                  background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
                  color: "#fff",
                  border: "none",
                  borderRadius: 8,
                  padding: "8px 20px",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: card.actionDisabled ? "wait" : "pointer",
                  opacity: card.actionDisabled ? 0.7 : 1,
                }}
              >
                {card.actionLabel}
              </button>
            ) : (
              <div style={{ color: "#9ca3af", fontWeight: 600, fontSize: 14 }}>{card.infoText}</div>
            )}
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
