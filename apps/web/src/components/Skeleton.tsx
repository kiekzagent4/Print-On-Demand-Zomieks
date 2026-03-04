/** Reusable skeleton loading components */
import { motion } from "framer-motion";

export function SkeletonLine({ width = "100%", height = "1rem" }: { width?: string; height?: string }) {
  return (
    <motion.div
      className="skeleton"
      initial={{ opacity: 0.5 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5, repeat: Infinity, repeatType: "reverse" }}
      style={{ width, height, borderRadius: "var(--radius-sm)" }}
    />
  );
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
      <SkeletonLine width="60%" height="1.2rem" />
      <div style={{ height: "0.75rem" }} />
      <SkeletonLine width="100%" />
      <div style={{ height: "0.5rem" }} />
      <SkeletonLine width="80%" />
      <div style={{ height: "1rem" }} />
      <SkeletonLine width="40%" height="2rem" />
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
        <SkeletonLine width="20%" height="0.85rem" />
        <SkeletonLine width="30%" height="0.85rem" />
        <SkeletonLine width="15%" height="0.85rem" />
        <SkeletonLine width="15%" height="0.85rem" />
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <motion.div 
          key={i} 
          style={{ display: "flex", gap: "1rem", marginBottom: "0.75rem" }}
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2, delay: i * 0.05 }}
        >
          <SkeletonLine width="20%" />
          <SkeletonLine width="30%" />
          <SkeletonLine width="15%" />
          <SkeletonLine width="15%" />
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
        visible: {
          transition: {
            staggerChildren: 0.05
          }
        }
      }}
    >
      {Array.from({ length: count }).map((_, i) => (
        <motion.div
          key={i}
          variants={{
            hidden: { opacity: 0, y: 15 },
            visible: { opacity: 1, y: 0 }
          }}
          transition={{ duration: 0.3 }}
        >
          <SkeletonCard />
        </motion.div>
      ))}
    </motion.div>
  );
}
