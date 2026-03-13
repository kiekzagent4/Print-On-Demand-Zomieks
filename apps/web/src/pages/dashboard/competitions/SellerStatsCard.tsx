import { motion } from "framer-motion";
import type { ProgressData } from "./types";

export function SellerStatsCard({
  entrantCount,
  progress,
}: {
  entrantCount: number;
  progress: ProgressData | null;
}) {
  if (!progress?.entered) return null;

  const tasks = [
    { label: "Sign Up", done: !!progress.task_signup, icon: "✅" },
    { label: "Create Design", done: !!progress.task_design, icon: "🎨" },
    { label: "Set Up Store", done: !!progress.task_website, icon: "🏪" },
    { label: "Share Store", done: !!progress.task_share_store, icon: "📤" },
    { label: "3 Referrals", done: !!progress.task_referrals, icon: "👥" },
    { label: "List Product", done: !!progress.task_list_product, icon: "📦" },
  ];

  const completedTasks = tasks.filter((t) => t.done).length;
  const progressPct = Math.round((completedTasks / tasks.length) * 100);

  const stats = [
    { label: "Total Entrants", value: entrantCount, color: "#7c3aed", icon: "👥" },
    { label: "Your Entries", value: progress.totalEntries ?? 1, color: "#10b981", icon: "🎟️" },
    { label: "Your Referrals", value: progress.total_referrals ?? 0, color: "#3b82f6", icon: "🔗" },
    { label: "Tasks Done", value: `${completedTasks}/${tasks.length}`, color: "#f59e0b", icon: "📋" },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      style={{
        background: "#fff",
        borderRadius: 16,
        padding: 28,
        margin: "24px 0",
        boxShadow: "0 4px 24px rgba(0,0,0,0.06)",
      }}
    >
      <h2 style={{ margin: "0 0 20px", fontSize: 20, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
        📊 Your Competition Stats
      </h2>

      {/* Stats grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12, marginBottom: 24 }}>
        {stats.map((s) => (
          <motion.div
            key={s.label}
            whileHover={{ scale: 1.04 }}
            style={{
              background: `${s.color}10`,
              border: `1px solid ${s.color}30`,
              borderRadius: 12,
              padding: "16px 12px",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: 24 }}>{s.icon}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: s.color, margin: "4px 0" }}>{s.value}</div>
            <div style={{ fontSize: 12, color: "#6b7280", fontWeight: 500 }}>{s.label}</div>
          </motion.div>
        ))}
      </div>

      {/* Progress bar */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>Task Completion</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: progress.is_qualified ? "#10b981" : "#7c3aed" }}>
            {progress.is_qualified ? "✅ Qualified!" : `${progressPct}%`}
          </span>
        </div>
        <div style={{ height: 8, background: "#e5e7eb", borderRadius: 4, overflow: "hidden" }}>
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 1, ease: "easeOut" }}
            style={{
              height: "100%",
              background: progress.is_qualified
                ? "linear-gradient(90deg, #10b981, #059669)"
                : "linear-gradient(90deg, #7c3aed, #a78bfa)",
              borderRadius: 4,
            }}
          />
        </div>
      </div>

      {/* Task checklist */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8 }}>
        {tasks.map((t) => (
          <div
            key={t.label}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "8px 12px",
              borderRadius: 8,
              background: t.done ? "#f0fdf4" : "#f9fafb",
              border: `1px solid ${t.done ? "#bbf7d0" : "#e5e7eb"}`,
              fontSize: 13,
              fontWeight: 500,
              color: t.done ? "#166534" : "#9ca3af",
              transition: "all 0.2s",
            }}
          >
            <span style={{ fontSize: 16 }}>{t.done ? "✅" : "⬜"}</span>
            <span style={{ textDecoration: t.done ? "line-through" : "none" }}>{t.label}</span>
          </div>
        ))}
      </div>

      {/* Bonus entries */}
      {(progress.bonus_kyc || progress.bonus_sale || progress.bonus_social_share) ? (
        <div style={{ marginTop: 16, padding: "12px 16px", background: "#fefce8", borderRadius: 10, border: "1px solid #fde68a" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "#92400e", marginBottom: 6 }}>🌟 Bonus Entries Earned</div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 12, color: "#78350f" }}>
            {progress.bonus_kyc ? <span>+1 KYC Verified</span> : null}
            {progress.bonus_sale ? <span>+2 Made a Sale</span> : null}
            {progress.bonus_social_share ? <span>+1 Social Share</span> : null}
            {(progress.total_referrals ?? 0) > 3 && (
              <span>+{(progress.total_referrals ?? 0) - 3} Extra Referrals</span>
            )}
          </div>
        </div>
      ) : null}
    </motion.div>
  );
}
