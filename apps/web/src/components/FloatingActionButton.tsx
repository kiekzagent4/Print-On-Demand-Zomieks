import { motion } from "framer-motion";

/* ------------------------------------------------------------------ */
/*  FloatingActionButton (FAB)                                         */
/*  Native-style FAB with entrance animation and press feedback.       */
/* ------------------------------------------------------------------ */

export interface FABProps {
  /** Click handler */
  onClick: () => void;
  /** Icon/emoji to display */
  icon?: React.ReactNode;
  /** Label text (optional, shown beside icon) */
  label?: string;
  /** Position from bottom in px (default: 80 to sit above bottom nav) */
  bottom?: number;
  /** Position from right in px (default: 20) */
  right?: number;
  /** Background gradient or color */
  background?: string;
  /** Whether to show the FAB */
  visible?: boolean;
}

export function FloatingActionButton({
  onClick,
  icon = "+",
  label,
  bottom = 80,
  right = 20,
  background = "linear-gradient(135deg, #7c3aed, #a855f7)",
  visible = true,
}: FABProps) {
  if (!visible) return null;

  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0, opacity: 0 }}
      whileTap={{ scale: 0.9 }}
      whileHover={{ scale: 1.05 }}
      transition={{ type: "spring", damping: 15, stiffness: 300, delay: 0.3 }}
      style={{
        position: "fixed",
        bottom: `calc(${bottom}px + env(safe-area-inset-bottom, 0px))`,
        right,
        zIndex: 90,
        width: label ? "auto" : 56,
        height: 56,
        borderRadius: label ? 28 : "50%",
        border: "none",
        background,
        color: "#fff",
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: label ? 8 : 0,
        padding: label ? "0 20px 0 16px" : 0,
        fontSize: label ? "0.9rem" : "1.5rem",
        fontWeight: 700,
        boxShadow: "0 6px 20px rgba(124,58,237,0.35), 0 2px 8px rgba(0,0,0,0.1)",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <span style={{ fontSize: "1.3rem", lineHeight: 1 }}>{icon}</span>
      {label && <span>{label}</span>}
    </motion.button>
  );
}

export default FloatingActionButton;
