import { useCart } from "../context/CartContext";

type CartIconProps = {
  /** Text / icon color — should match the navbar text color */
  color?: string;
  /** Whether the navbar has a dark background (affects hover / badge styles) */
  darkBg?: boolean;
};

export function CartIcon({ color = "#fff", darkBg = true }: CartIconProps) {
  const { itemCount, setIsOpen } = useCart();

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
        background: "none",
        border: "none",
        color,
        cursor: "pointer",
        padding: "4px",
        opacity: 0.85,
        transition: "opacity 0.2s ease",
      }}
      onMouseEnter={(e) => { e.currentTarget.style.opacity = "1"; }}
      onMouseLeave={(e) => { e.currentTarget.style.opacity = "0.85"; }}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
        <line x1="3" y1="6" x2="21" y2="6" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      </svg>
      {itemCount > 0 && (
        <span style={{
          position: "absolute", top: -2, right: -6,
          minWidth: 16, height: 16, borderRadius: 999,
          background: "#ef4444", color: "#fff",
          fontSize: "0.6rem", fontWeight: 700,
          display: "flex", alignItems: "center", justifyContent: "center",
          padding: "0 3px", border: `2px solid ${darkBg ? "transparent" : "transparent"}`,
        }}>
          {itemCount > 99 ? "99+" : itemCount}
        </span>
      )}
    </button>
  );
}
