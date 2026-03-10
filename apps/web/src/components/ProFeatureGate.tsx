import { motion } from "framer-motion";

type ProFeatureGateProps = {
  /** Large emoji or icon to show */
  icon: string;
  /** Feature name */
  title: string;
  /** Description of what the feature does */
  description: string;
  /** Specific benefits to list */
  benefits?: string[];
  /** Price text to show on the CTA */
  priceText?: string;
  /** Link for the CTA button (defaults to /dashboard/settings) */
  ctaLink?: string;
  /** CTA button label */
  ctaLabel?: string;
  /** Optional secondary CTA */
  secondaryCta?: { label: string; onClick: () => void };
  /** Animation delay */
  delay?: number;
};

export function ProFeatureGate({
  icon,
  title,
  description,
  benefits,
  priceText = "R299/mo",
  ctaLink = "/dashboard/settings",
  ctaLabel = "Upgrade to Pro",
  secondaryCta,
  delay = 0.1,
}: ProFeatureGateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      style={{
        position: "relative",
        overflow: "hidden",
        borderRadius: "var(--radius-lg, 16px)",
        background: "linear-gradient(145deg, #ffffff 0%, #faf5ff 100%)",
        border: "1px solid rgba(123, 44, 191, 0.12)",
        boxShadow: "0 8px 40px rgba(123, 44, 191, 0.08), 0 2px 8px rgba(0,0,0,0.04)",
        padding: "2.5rem 2rem",
        textAlign: "center",
      }}
    >
      {/* Animated gradient border glow */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: "3px",
          background: "linear-gradient(90deg, #7b2cbf, #6366f1, #a651e8, #7b2cbf)",
          backgroundSize: "200% 100%",
          animation: "proGateGlow 3s linear infinite",
        }}
      />

      {/* Floating background shapes */}
      <div style={{ position: "absolute", top: "10%", right: "5%", width: 120, height: 120, borderRadius: "50%", background: "radial-gradient(circle, rgba(123,44,191,0.06) 0%, transparent 70%)", pointerEvents: "none" }} />
      <div style={{ position: "absolute", bottom: "10%", left: "8%", width: 80, height: 80, borderRadius: "50%", background: "radial-gradient(circle, rgba(99,102,241,0.05) 0%, transparent 70%)", pointerEvents: "none" }} />

      {/* Lock badge */}
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: delay + 0.2, type: "spring", stiffness: 400, damping: 15 }}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "0.4rem",
          padding: "4px 14px",
          borderRadius: "100px",
          background: "linear-gradient(135deg, #7b2cbf, #6366f1)",
          color: "#fff",
          fontSize: "0.7rem",
          fontWeight: 700,
          letterSpacing: "0.5px",
          textTransform: "uppercase" as const,
          marginBottom: "1.25rem",
        }}
      >
        <span style={{ fontSize: "0.8rem" }}>🔒</span> PRO FEATURE
      </motion.div>

      {/* Icon */}
      <motion.div
        initial={{ scale: 0.5, rotate: -10 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ delay: delay + 0.15, type: "spring", stiffness: 300, damping: 12 }}
        style={{ fontSize: "3.5rem", lineHeight: 1, marginBottom: "1rem" }}
      >
        {icon}
      </motion.div>

      {/* Title */}
      <h3
        style={{
          margin: "0 0 0.6rem",
          fontSize: "1.35rem",
          fontWeight: 800,
          color: "var(--color-text, #0e1318)",
          letterSpacing: "-0.3px",
        }}
      >
        {title}
      </h3>

      {/* Description */}
      <p
        style={{
          color: "var(--color-text-muted, #6b7581)",
          fontSize: "0.9rem",
          lineHeight: 1.7,
          maxWidth: "420px",
          margin: "0 auto 1.5rem",
        }}
      >
        {description}
      </p>

      {/* Benefits list */}
      {benefits && benefits.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: delay + 0.3 }}
          style={{
            display: "inline-block",
            textAlign: "left",
            background: "rgba(123, 44, 191, 0.04)",
            border: "1px solid rgba(123, 44, 191, 0.08)",
            borderRadius: "12px",
            padding: "1rem 1.5rem",
            marginBottom: "1.5rem",
          }}
        >
          {benefits.map((b, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.6rem",
                padding: "0.3rem 0",
                fontSize: "0.85rem",
                color: "var(--color-text-secondary, #3b434c)",
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 20,
                  height: 20,
                  borderRadius: "50%",
                  background: "linear-gradient(135deg, #7b2cbf, #6366f1)",
                  color: "#fff",
                  fontSize: "0.6rem",
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                ✓
              </span>
              {b}
            </div>
          ))}
        </motion.div>
      )}

      {/* CTA area */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.75rem" }}>
        <motion.a
          href={ctaLink}
          whileHover={{ scale: 1.03, boxShadow: "0 8px 30px rgba(123,44,191,0.35)" }}
          whileTap={{ scale: 0.97 }}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.5rem",
            padding: "0.85rem 2rem",
            background: "linear-gradient(135deg, #7b2cbf 0%, #6366f1 100%)",
            color: "#fff",
            borderRadius: "12px",
            textDecoration: "none",
            fontWeight: 700,
            fontSize: "0.95rem",
            letterSpacing: "0.2px",
            boxShadow: "0 4px 20px rgba(123,44,191,0.25)",
            cursor: "pointer",
            border: "none",
          }}
        >
          <span>⚡</span> {ctaLabel} — {priceText}
        </motion.a>

        {secondaryCta && (
          <button
            onClick={secondaryCta.onClick}
            style={{
              background: "none",
              border: "none",
              color: "var(--color-text-muted, #6b7581)",
              fontSize: "0.8rem",
              cursor: "pointer",
              textDecoration: "underline",
              padding: "0.25rem",
            }}
          >
            {secondaryCta.label}
          </button>
        )}

        <p style={{ color: "var(--color-text-muted, #9ca3af)", fontSize: "0.75rem", margin: 0 }}>
          Cancel anytime. All your data stays safe.
        </p>
      </div>

      {/* CSS animation for the gradient border */}
      <style>{`
        @keyframes proGateGlow {
          0% { background-position: 0% 50%; }
          100% { background-position: 200% 50%; }
        }
      `}</style>
    </motion.div>
  );
}
