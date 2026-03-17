import { motion } from "framer-motion";
import { useCountUp } from "./shared";

function HeroStat({ stat, delay }: { stat: { label: string; value: number; prefix: string; suffix: string }; delay: number }) {
  const [value, ref] = useCountUp(stat.value, 1500);
  const formatted = stat.value >= 10000 ? `${stat.prefix}${(value / 1000).toFixed(value >= stat.value ? 0 : 1)}k${stat.suffix}` : `${stat.prefix}${value.toLocaleString()}${stat.suffix}`;
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay, duration: 0.5 }}
      style={{ textAlign: "center" }}
    >
      <div style={{
        fontSize: "2.5rem", fontWeight: 800, color: "#0f172a", lineHeight: 1,
        background: "linear-gradient(135deg,#7c3aed,#ec4899)",
        WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
      }}>{formatted}</div>
      <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#94a3b8", marginTop: "0.35rem" }}>{stat.label}</div>
    </motion.div>
  );
}

interface StatsBarSectionProps {
  heroStats: { label: string; value: number; prefix: string; suffix: string }[];
}

export function StatsBarSection({ heroStats }: StatsBarSectionProps) {
  return (
    <section style={{ padding: "3rem 1.5rem", background: "#fff", borderBottom: "1px solid rgba(0,0,0,0.04)" }}>
      <div className="landing-stats-bar" style={{ maxWidth: 900, margin: "0 auto", display: "flex", justifyContent: "center", gap: "4rem", flexWrap: "wrap" }}>
        {heroStats.map((stat, i) => (
          <HeroStat key={stat.label} stat={stat} delay={i * 0.15} />
        ))}
      </div>
    </section>
  );
}
