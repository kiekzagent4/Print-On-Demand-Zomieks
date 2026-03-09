/** Reusable skeleton loading components with shimmer animation */
import { motion } from "framer-motion";

/* ---- Base shimmer block ---- */

function ShimmerBlock({ width = "100%", height = "1rem", borderRadius = "var(--radius-sm)", style }: {
  width?: string | number;
  height?: string | number;
  borderRadius?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={{
        width, height, borderRadius,
        background: "linear-gradient(90deg, var(--color-border-light, #f1f3f5) 25%, var(--color-surface-hover, #e8eaed) 50%, var(--color-border-light, #f1f3f5) 75%)",
        backgroundSize: "200% 100%",
        animation: "skeleton-shimmer 1.5s ease-in-out infinite",
        ...style,
      }}
    />
  );
}

/* ---- Exported primitives ---- */

export function SkeletonLine({ width = "100%", height = "1rem" }: { width?: string; height?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0.6 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
    >
      <ShimmerBlock width={width} height={height} />
    </motion.div>
  );
}

export function SkeletonCircle({ size = 40 }: { size?: number }) {
  return <ShimmerBlock width={size} height={size} borderRadius="50%" />;
}

export function SkeletonCard() {
  return (
    <motion.div
      className="glass-card"
      style={{ padding: "1.25rem" }}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <ShimmerBlock width="60%" height="1.2rem" />
      <div style={{ height: "0.75rem" }} />
      <ShimmerBlock width="100%" height="1rem" />
      <div style={{ height: "0.5rem" }} />
      <ShimmerBlock width="80%" height="1rem" />
      <div style={{ height: "1rem" }} />
      <ShimmerBlock width="40%" height="2rem" />
    </motion.div>
  );
}

export function SkeletonTable({ rows = 5 }: { rows?: number }) {
  return (
    <motion.div
      className="glass-card"
      style={{ padding: "1rem" }}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div style={{ display: "flex", gap: "1rem", marginBottom: "1rem" }}>
        <ShimmerBlock width="20%" height="0.85rem" />
        <ShimmerBlock width="30%" height="0.85rem" />
        <ShimmerBlock width="15%" height="0.85rem" />
        <ShimmerBlock width="15%" height="0.85rem" />
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <motion.div
          key={i}
          style={{ display: "flex", gap: "1rem", marginBottom: "0.75rem" }}
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2, delay: i * 0.05 }}
        >
          <ShimmerBlock width="20%" height="1rem" />
          <ShimmerBlock width="30%" height="1rem" />
          <ShimmerBlock width="15%" height="1rem" />
          <ShimmerBlock width="15%" height="1rem" />
        </motion.div>
      ))}
    </motion.div>
  );
}

export function SkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <motion.div
      style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "1rem" }}
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.05 } },
      }}
    >
      {Array.from({ length: count }).map((_, i) => (
        <motion.div
          key={i}
          variants={{
            hidden: { opacity: 0, y: 15 },
            visible: { opacity: 1, y: 0 },
          }}
          transition={{ duration: 0.3 }}
        >
          <SkeletonCard />
        </motion.div>
      ))}
    </motion.div>
  );
}

/* ---- Page-specific skeletons ---- */

/** Dashboard Overview page skeleton — stat cards + charts */
export function SkeletonDashboard() {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
      {/* Quick actions */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "var(--space-3, 0.75rem)", marginBottom: "var(--space-6, 1.5rem)" }}>
        {[1, 2, 3, 4].map((i) => (
          <ShimmerBlock key={i} height="52px" borderRadius="var(--radius-md, 12px)" />
        ))}
      </div>
      {/* KPI cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "var(--space-4, 1rem)", marginBottom: "var(--space-6, 1.5rem)" }}>
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05, duration: 0.3 }}
            style={{ padding: "1.25rem", borderRadius: "var(--radius-md, 12px)", background: "var(--color-surface, white)", border: "1px solid var(--color-border-light, #f1f3f5)" }}
          >
            <ShimmerBlock width="50%" height="0.75rem" style={{ marginBottom: 12 }} />
            <ShimmerBlock width="70%" height="1.8rem" />
          </motion.div>
        ))}
      </div>
      {/* Chart placeholders */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-6, 1.5rem)" }}>
        {[1, 2].map((i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 + i * 0.1, duration: 0.4 }}
            style={{ padding: "1.5rem", borderRadius: "var(--radius-md, 12px)", background: "var(--color-surface, white)", border: "1px solid var(--color-border-light, #f1f3f5)" }}
          >
            <ShimmerBlock width="40%" height="1.1rem" style={{ marginBottom: 20 }} />
            <ShimmerBlock width="100%" height="220px" borderRadius="var(--radius-sm, 8px)" />
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}

/** Orders page skeleton — table with filters */
export function SkeletonOrders() {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
      {/* Summary cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-4, 1rem)", marginBottom: "var(--space-6, 1.5rem)" }}>
        {[1, 2, 3].map((i) => (
          <div key={i} style={{ padding: "1.25rem", borderRadius: "var(--radius-md, 12px)", background: "var(--color-surface, white)", border: "1px solid var(--color-border-light, #f1f3f5)" }}>
            <ShimmerBlock width="40%" height="0.75rem" style={{ marginBottom: 10 }} />
            <ShimmerBlock width="60%" height="1.5rem" />
          </div>
        ))}
      </div>
      {/* Filter bar */}
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "var(--space-4, 1rem)" }}>
        {["All", "Pending", "Paid", "Shipped", "Delivered"].map((f) => (
          <ShimmerBlock key={f} width="80px" height="34px" borderRadius="var(--radius-full, 9999px)" />
        ))}
      </div>
      {/* Table */}
      <SkeletonTable rows={6} />
    </motion.div>
  );
}

/** Product grid skeleton */
export function SkeletonProductGrid({ count = 6 }: { count?: number }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "1.5rem" }}>
      {Array.from({ length: count }).map((_, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.05, duration: 0.3 }}
          style={{ borderRadius: "var(--radius-md, 12px)", overflow: "hidden", background: "var(--color-surface, white)", border: "1px solid var(--color-border-light, #f1f3f5)" }}
        >
          <ShimmerBlock width="100%" height="240px" borderRadius="0" />
          <div style={{ padding: "1.5rem" }}>
            <ShimmerBlock width="65%" height="1rem" style={{ marginBottom: 12 }} />
            <ShimmerBlock width="40%" height="0.85rem" />
          </div>
        </motion.div>
      ))}
    </div>
  );
}

/** Storefront page skeleton — hero + product grid */
export function SkeletonStorefront() {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
      {/* Hero banner */}
      <ShimmerBlock width="100%" height="320px" borderRadius="var(--radius-lg, 16px)" style={{ marginBottom: "2rem" }} />
      {/* Product grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "1.25rem" }}>
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06, duration: 0.3 }}
            style={{ borderRadius: "var(--radius-md, 12px)", overflow: "hidden", background: "var(--color-surface, white)" }}
          >
            <ShimmerBlock width="100%" height="200px" borderRadius="0" />
            <div style={{ padding: "1rem" }}>
              <ShimmerBlock width="70%" height="0.9rem" style={{ marginBottom: 8 }} />
              <ShimmerBlock width="30%" height="1.1rem" />
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
