import { motion } from "framer-motion";
import type { LeaderboardEntry } from "./types";
import { anonymizeName } from "./helpers";

export function ReferralLeaderboard({
  leaderboard,
  userId,
}: {
  leaderboard: LeaderboardEntry[];
  userId: string | undefined;
}) {
  if (leaderboard.length === 0) return null;

  const rankEmojis: Record<number, string> = { 0: "🥇", 1: "🥈", 2: "🥉" };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.55 }}
      style={{
        background: "#fff",
        borderRadius: 16,
        padding: 32,
        margin: "24px 0",
        boxShadow: "0 4px 24px rgba(0,0,0,0.06)",
      }}
    >
      <h2 style={{ margin: "0 0 20px", fontSize: 22, fontWeight: 700 }}>
        Referral Leaderboard
      </h2>

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }} role="table">
          <thead>
            <tr style={{ borderBottom: "2px solid #e5e7eb", textAlign: "left" }}>
              <th style={{ padding: "10px 12px", fontWeight: 600 }}>Rank</th>
              <th style={{ padding: "10px 12px", fontWeight: 600 }}>Seller</th>
              <th style={{ padding: "10px 12px", fontWeight: 600, textAlign: "right" }}>Referrals</th>
            </tr>
          </thead>
          <tbody>
            {leaderboard.slice(0, 10).map((entry, idx) => {
              const isMe = entry.seller_id === userId;
              return (
                <tr
                  key={entry.seller_id}
                  style={{
                    borderBottom: "1px solid #f3f4f6",
                    background: isMe ? "linear-gradient(90deg, #ede9fe, #f5f3ff)" : undefined,
                    fontWeight: isMe ? 700 : 400,
                  }}
                >
                  <td style={{ padding: "10px 12px" }}>
                    {rankEmojis[idx] ?? idx + 1}
                  </td>
                  <td style={{ padding: "10px 12px" }}>
                    {anonymizeName(entry.name)}
                    {isMe && (
                      <span
                        style={{
                          marginLeft: 8,
                          background: "#7c3aed",
                          color: "#fff",
                          padding: "2px 8px",
                          borderRadius: 4,
                          fontSize: 11,
                          fontWeight: 600,
                        }}
                      >
                        YOU
                      </span>
                    )}
                  </td>
                  <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 700, color: "#7c3aed" }}>
                    {entry.total_referrals}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p style={{ margin: "16px 0 0", fontSize: 13, color: "#6b7280", fontStyle: "italic" }}>
        Each referral beyond 3 = +1 bonus entry!
      </p>
    </motion.div>
  );
}
