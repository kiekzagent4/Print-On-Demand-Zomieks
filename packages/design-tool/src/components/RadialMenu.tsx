import { useEffect, useRef } from "react";

/* ------------------------------------------------------------------ */
/*  RadialMenu — mobile long-press context menu for design objects     */
/*  Shows a circular menu around the touch point with quick actions.   */
/* ------------------------------------------------------------------ */

export interface RadialMenuItem {
  icon: string;
  label: string;
  action: () => void;
  color?: string;
}

interface RadialMenuProps {
  /** Position on screen (clientX/Y from touch) */
  x: number;
  y: number;
  /** Menu items to show (max 6) */
  items: RadialMenuItem[];
  /** Called when the menu should close */
  onClose: () => void;
}

const RADIUS = 70; // Distance from center to items
const ITEM_SIZE = 44;
const SMALL_RADIUS = 55; // Narrower viewports

export function RadialMenu({ x, y, items, onClose }: RadialMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  // Close on outside tap
  useEffect(() => {
    const handleClick = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    // Delay to avoid immediate close from the long-press touch
    const timer = setTimeout(() => {
      document.addEventListener("touchstart", handleClick, { passive: true });
      document.addEventListener("mousedown", handleClick);
    }, 100);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("touchstart", handleClick);
      document.removeEventListener("mousedown", handleClick);
    };
  }, [onClose]);

  // Use smaller radius on narrow viewports
  const effectiveRadius = window.innerWidth < 400 ? SMALL_RADIUS : RADIUS;

  // Calculate positions around the center
  const angleStep = (2 * Math.PI) / Math.max(items.length, 1);
  const startAngle = -Math.PI / 2; // Start at top

  // Clamp position so menu doesn't overflow screen
  const cx = Math.max(effectiveRadius + 20, Math.min(window.innerWidth - effectiveRadius - 20, x));
  const cy = Math.max(effectiveRadius + 20, Math.min(window.innerHeight - effectiveRadius - 20, y));

  return (
    <div
      ref={menuRef}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        zIndex: 9999,
        pointerEvents: "auto",
      }}
    >
      {/* Backdrop */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(0,0,0,0.15)",
        }}
        onClick={onClose}
      />

      {/* Center dot */}
      <div
        style={{
          position: "absolute",
          left: cx - 4,
          top: cy - 4,
          width: 8,
          height: 8,
          borderRadius: "50%",
          background: "rgba(124,58,237,0.3)",
        }}
      />

      {/* Menu items */}
      {items.map((item, i) => {
        const angle = startAngle + i * angleStep;
        const ix = cx + Math.cos(angle) * effectiveRadius - ITEM_SIZE / 2;
        const iy = cy + Math.sin(angle) * effectiveRadius - ITEM_SIZE / 2;

        return (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              item.action();
              onClose();
            }}
            style={{
              position: "absolute",
              left: ix,
              top: iy,
              width: ITEM_SIZE,
              height: ITEM_SIZE,
              borderRadius: "50%",
              border: "none",
              background: item.color || "#fff",
              boxShadow: "0 4px 16px rgba(0,0,0,0.15)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              fontSize: "1rem",
              color: "#1e293b",
              animation: `radialItemIn 0.2s cubic-bezier(0.22, 1, 0.36, 1) ${i * 0.04}s both`,
              WebkitTapHighlightColor: "transparent",
            }}
            title={item.label}
          >
            {item.icon}
          </button>
        );
      })}

      <style>{`
        @keyframes radialItemIn {
          from { transform: scale(0); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

export default RadialMenu;
