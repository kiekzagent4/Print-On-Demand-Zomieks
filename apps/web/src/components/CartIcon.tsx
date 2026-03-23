import { useCart } from "../context/CartContext";

type CartIconProps = {
  /** Text / icon color — should match the navbar text color */
  color?: string;
  /** Whether the navbar has a dark background (affects hover / badge styles) */
  darkBg?: boolean;
};

export function CartIcon({ color = "#fff", darkBg = true }: CartIconProps) {
  const { itemCount, setIsOpen } = useCart();

  const hoverBg = darkBg ? "rgba(255,255,255,0.25)" : "rgba(0,0,0,0.08)";
  const restBg  = darkBg ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.04)";
  const borderColor = darkBg ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.1)";

  return (
    <button
      type="button"
      onClick={() => setIsOpen(true)}
      aria-label={`Shopping cart${itemCount > 0 ? `, ${itemCount} items` : ""}`}
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 40,
        height: 40,
        borderRadius: 20,
        background: restBg,
        backdropFilter: "blur(8px)",
        border: `1px solid ${borderColor}`,
        color,
        cursor: "pointer",
        transition: "all 0.2s ease",
      }}
      onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = restBg; }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="9" cy="21" r="1" />
        <circle cx="20" cy="21" r="1" />
        <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
      </svg>
      {itemCount > 0 && (
        <span style={{
          position: "absolute", top: -4, right: -4,
          minWidth: 18, height: 18, borderRadius: 999,
          background: "#ef4444", color: "#fff",
          fontSize: "0.65rem", fontWeight: 700,
          display: "flex", alignItems: "center", justifyContent: "center",
          padding: "0 4px", border: `2px solid ${darkBg ? "#fff" : "#f8f8f8"}`,
        }}>
          {itemCount > 99 ? "99+" : itemCount}
        </span>
      )}
    </button>
  );
}
