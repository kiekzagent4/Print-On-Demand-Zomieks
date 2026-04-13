import { motion } from "framer-motion";

type DailyChallengeProps = {
  challenge: { type: string; label: string; description: string; icon: string } | null;
  claimed: boolean;
  totalDailyClaims: number;
  claiming: boolean;
  onClaim: () => void;
};

export function DailyChallenge({ challenge, claimed, totalDailyClaims, claiming, onClaim }: DailyChallengeProps) {
  if (!challenge) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.35 }}
      style={{
        background: claimed
          ? "linear-gradient(135deg, #f0fdf4, #ecfdf5)"
          : "linear-gradient(135deg, #faf5ff, #f5f3ff)",
        borderRadius: 16,
        padding: "24px 28px",
        margin: "20px 0",
        border: claimed ? "1px solid #bbf7d0" : "1px solid #e9d5ff",
        boxShadow: "0 4px 20px rgba(0,0,0,0.04)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <span style={{ fontSize: "1.5rem" }}>{challenge.icon}</span>
            <div>
              <div style={{ fontSize: "0.68rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: claimed ? "#059669" : "#7c3aed" }}>
                Daily Challenge
              </div>
              <div style={{ fontSize: "1rem", fontWeight: 700, color: "#111827" }}>
                {challenge.label}
              </div>
            </div>
          </div>
          <p style={{ margin: 0, fontSize: "0.82rem", color: "#6b7280", lineHeight: 1.4 }}>
            {claimed
              ? "Done! Come back tomorrow for another +1 entry."
              : challenge.description}
          </p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
          {claimed ? (
            <div style={{
              width: 48, height: 48, borderRadius: "50%",
              background: "#059669", color: "#fff",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: "1.3rem", fontWeight: 800,
            }}>
              {"\u2713"}
            </div>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={onClaim}
              disabled={claiming}
              style={{
                padding: "10px 20px", borderRadius: 10, border: "none",
                background: "linear-gradient(135deg, #7c3aed, #6366f1)",
                color: "#fff", fontWeight: 700, fontSize: "0.85rem",
                cursor: claiming ? "wait" : "pointer",
                opacity: claiming ? 0.7 : 1,
                whiteSpace: "nowrap",
              }}
            >
              {claiming ? "Claiming..." : "Claim +1 Entry"}
            </button>
          )}
          {totalDailyClaims > 0 && (
            <span style={{ fontSize: "0.68rem", color: "#7c3aed", fontWeight: 600 }}>
              {totalDailyClaims} daily {totalDailyClaims === 1 ? "entry" : "entries"} earned
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}
