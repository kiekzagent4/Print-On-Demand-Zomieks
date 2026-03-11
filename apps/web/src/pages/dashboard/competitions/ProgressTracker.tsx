import { motion } from "framer-motion";
import type { NavigateFunction } from "react-router-dom";
import type { ProgressData } from "./types";

export function ProgressTracker({
  progress,
  refreshingTasks,
  sharingStore,
  onRefreshTasks,
  onShareStore,
  navigate,
}: {
  progress: ProgressData;
  refreshingTasks: boolean;
  sharingStore: boolean;
  onRefreshTasks: () => void;
  onShareStore: () => void;
  navigate: NavigateFunction;
}) {
  const completedSteps = [
    progress.task_signup,
    progress.task_design,
    progress.task_website,
    progress.task_share_store,
    progress.task_referrals,
    progress.task_list_product,
  ].filter(Boolean).length;

  const steps = [
    { done: progress.task_signup, label: "Sign Up", icon: "📝", link: null as string | null, action: null as string | null },
    { done: progress.task_design, label: "Create a Design", icon: "🎨", link: "/dashboard/products/design", action: null },
    { done: progress.task_website, label: "Build Website", icon: "🌐", link: "/dashboard/storefront", action: null },
    { done: progress.task_share_store, label: "Share Your Store", icon: "📤", link: null, action: "share-store" },
    { done: progress.task_referrals, label: "Refer 3 People", icon: "👥", link: null, action: null },
    { done: progress.task_list_product, label: "List a Product", icon: "📦", link: "/dashboard/products", action: null },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.4 }}
      style={{
        background: "#fff",
        borderRadius: 16,
        padding: 32,
        margin: "24px 0",
        boxShadow: "0 4px 24px rgba(0,0,0,0.06)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 24,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Your Progress</h2>
        <button
          onClick={onRefreshTasks}
          disabled={refreshingTasks}
          aria-label="Refresh progress"
          style={{
            background: "#f3f4f6",
            border: "1px solid #e5e7eb",
            borderRadius: 8,
            padding: "8px 16px",
            fontSize: 13,
            cursor: refreshingTasks ? "wait" : "pointer",
            fontWeight: 500,
          }}
        >
          {refreshingTasks ? "Refreshing..." : "Refresh Progress"}
        </button>
      </div>

      {/* Progress bar */}
      <div
        style={{
          background: "#e5e7eb",
          borderRadius: 100,
          height: 10,
          marginBottom: 32,
          overflow: "hidden",
        }}
        role="progressbar"
        aria-valuenow={completedSteps}
        aria-valuemin={0}
        aria-valuemax={6}
      >
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${(completedSteps / 6) * 100}%` }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          style={{
            height: "100%",
            background:
              completedSteps === 6
                ? "linear-gradient(90deg, #10b981, #059669)"
                : "linear-gradient(90deg, #7c3aed, #c084fc)",
            borderRadius: 100,
          }}
        />
      </div>

      {/* Stepper */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          position: "relative",
          flexWrap: "wrap",
          gap: "16px 0",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: 20,
            left: "8%",
            right: "8%",
            height: 3,
            background: "#e5e7eb",
            zIndex: 0,
          }}
          aria-hidden="true"
        />

        {steps.map((step, idx) => (
          <div
            key={idx}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              flex: "1 1 16%",
              minWidth: 90,
              position: "relative",
              zIndex: 1,
            }}
          >
            <motion.div
              whileHover={{ scale: 1.1 }}
              style={{
                width: 42,
                height: 42,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: step.done ? 20 : 16,
                fontWeight: 700,
                background: step.done
                  ? "linear-gradient(135deg, #10b981, #059669)"
                  : "#f3f4f6",
                color: step.done ? "#fff" : "#9ca3af",
                border: step.done ? "3px solid #059669" : "3px solid #e5e7eb",
                cursor: step.link || step.action === "share-store" ? "pointer" : "default",
                marginBottom: 8,
              }}
              onClick={() => {
                if (step.link) navigate(step.link);
                if (step.action === "share-store" && !step.done) onShareStore();
              }}
              role="button"
              aria-label={`${step.label} — ${step.done ? "completed" : "pending"}`}
            >
              {step.done ? "✓" : step.icon}
            </motion.div>

            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: step.done ? "#059669" : "#6b7280",
                textAlign: "center",
                lineHeight: 1.3,
              }}
            >
              {step.label}
            </span>

            {step.link && !step.done && (
              <button
                onClick={() => navigate(step.link!)}
                style={{
                  marginTop: 4,
                  background: "none",
                  border: "none",
                  color: "#7c3aed",
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: "pointer",
                  textDecoration: "underline",
                  padding: 0,
                }}
              >
                Go
              </button>
            )}

            {step.action === "share-store" && !step.done && (
              <button
                onClick={onShareStore}
                disabled={sharingStore}
                style={{
                  marginTop: 4,
                  background: "#7c3aed",
                  border: "none",
                  color: "#fff",
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: sharingStore ? "wait" : "pointer",
                  padding: "4px 10px",
                  borderRadius: 6,
                }}
              >
                {sharingStore ? "..." : "Share Now"}
              </button>
            )}
          </div>
        ))}
      </div>

      {progress.is_qualified && (
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          style={{
            marginTop: 24,
            background: "linear-gradient(135deg, #ecfdf5, #d1fae5)",
            border: "2px solid #10b981",
            borderRadius: 12,
            padding: "16px 24px",
            textAlign: "center",
          }}
        >
          <span style={{ fontSize: 16, fontWeight: 700, color: "#059669" }}>
            You're Fully Qualified! All tasks complete!
          </span>
        </motion.div>
      )}
    </motion.div>
  );
}
