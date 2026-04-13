/**
 * TrustBar — small horizontal strip of trust signals.
 *
 * Designed for two placements:
 *   - Above the "Pay" button on CheckoutPage (for cold buyers off TikTok)
 *   - Just under the "Add to cart" zone on ProductDetailPage
 *
 * Kept deliberately compact so it doesn't compete with the primary CTA.
 * Each badge is one icon + one short noun phrase. No marketing copy.
 */

import type { ReactNode } from "react";

export type TrustBarProps = {
  /** Drop or add badges per surface. Defaults cover the SA buyer journey. */
  items?: TrustItem[];
  /** "compact" pill row (default), or "stacked" for narrow sidebars. */
  layout?: "compact" | "stacked";
  /** Optional className passthrough. */
  className?: string;
};

type TrustItem = {
  icon: ReactNode;
  label: string;
};

const DEFAULT_ITEMS: TrustItem[] = [
  { icon: <Lock />, label: "Secure EFT via Ozow" },
  { icon: <Refund />, label: "14-day refund policy" },
  { icon: <Truck />, label: "Tracked SA delivery" },
  { icon: <Shield />, label: "ZAR — no card needed" },
];

export function TrustBar({ items = DEFAULT_ITEMS, layout = "compact", className }: TrustBarProps) {
  return (
    <ul
      className={className}
      style={{
        listStyle: "none",
        margin: 0,
        padding: layout === "stacked" ? "10px 0" : "10px 12px",
        display: "flex",
        flexDirection: layout === "stacked" ? "column" : "row",
        flexWrap: layout === "stacked" ? "nowrap" : "wrap",
        gap: layout === "stacked" ? 8 : 10,
        background: layout === "stacked" ? "transparent" : "rgba(15,23,42,0.025)",
        borderRadius: 10,
        border: layout === "stacked" ? "none" : "1px solid rgba(15,23,42,0.05)",
        justifyContent: "center",
      }}
    >
      {items.map((item) => (
        <li
          key={item.label}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: "0.78rem",
            fontWeight: 600,
            color: "#475569",
            whiteSpace: "nowrap",
          }}
        >
          <span aria-hidden style={{ display: "inline-flex", color: "#16a34a" }}>{item.icon}</span>
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/* ───────────────────────── tiny inline icons ───────────────────────── */

function Lock() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
function Refund() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}
function Truck() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <rect x="1" y="6" width="14" height="11" rx="1.5" />
      <path d="M15 9h4l3 4v4h-7" />
      <circle cx="6" cy="19" r="2" />
      <circle cx="18" cy="19" r="2" />
    </svg>
  );
}
function Shield() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2 4 5v6c0 5 3.5 8.5 8 11 4.5-2.5 8-6 8-11V5l-8-3z" />
    </svg>
  );
}
