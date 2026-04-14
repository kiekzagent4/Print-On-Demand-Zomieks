/* ------------------------------------------------------------------ *
 *  ProfitDisplay — the one pricing breakdown block that every surface *
 *  showing a markup editor should use.                                *
 *                                                                     *
 *  Design tool bottom bar, onboarding pricing step, ProductsPage row  *
 *  editor, DesignPage pricing panel — they used to each roll their    *
 *  own 3- or 4-row pricing breakdown with subtly different copy and   *
 *  in one case a drifted fee formula. Centralising in one component   *
 *  is the UX upgrade: sellers see the same breakdown everywhere, and  *
 *  if the platform fee ever changes we change one file.               *
 *                                                                     *
 *  Shows four rows:                                                   *
 *    Base cost         R250                                           *
 *    Selling price     R___                                           *
 *    Platform fee      R___   (small, muted)                          *
 *    Your profit       R___   (big, green, 700)                       *
 *                                                                     *
 *  The whole card uses a soft green tint so the profit feels like     *
 *  the hero of the frame — because it is.                             *
 * ------------------------------------------------------------------ */

import { useMemo } from "react";

export type ProfitDisplayProps = {
  /** Production cost the platform charges the seller. */
  basePrice: number;
  /** Seller's markup on top of basePrice. */
  markup: number;
  /** Platform fee as a percentage (e.g. 15 for 15% of markup). */
  platformFeePercent?: number;
  /**
   * Visual density. `default` is the full 4-row card. `compact` drops
   * padding for cramped places like a table row.
   */
  density?: "default" | "compact";
  /** Optional className passthrough for layout callers. */
  className?: string;
  /** Override the card width — defaults to 100% of parent. */
  style?: React.CSSProperties;
};

/**
 * Pure compute helper — exported for callers that want the raw numbers
 * (tests, aria-labels, analytics events).
 */
export function computeProfitBreakdown(
  basePrice: number,
  markup: number,
  platformFeePercent = 15,
) {
  const m = Math.max(0, markup);
  const sellingPrice = basePrice + m;
  const platformFee = Math.round(m * (platformFeePercent / 100) * 100) / 100;
  const profit = Math.max(0, m - platformFee);
  return { basePrice, sellingPrice, platformFee, profit };
}

const fmt = (v: number) => `R${v.toFixed(0)}`;

/* The three shades of green that make profit feel like the hero row. */
const PROFIT_GREEN = "#16a34a";
const PROFIT_BG = "rgba(22,163,74,0.08)";
const PROFIT_BORDER = "rgba(22,163,74,0.18)";

export function ProfitDisplay({
  basePrice,
  markup,
  platformFeePercent = 15,
  density = "default",
  className,
  style,
}: ProfitDisplayProps) {
  const { sellingPrice, platformFee, profit } = useMemo(
    () => computeProfitBreakdown(basePrice, markup, platformFeePercent),
    [basePrice, markup, platformFeePercent],
  );

  const pad = density === "compact" ? "10px 12px" : "14px 16px";
  const rowGap = density === "compact" ? 6 : 8;
  const profitSize = density === "compact" ? "1.35rem" : "1.6rem";

  return (
    <div
      className={className}
      role="group"
      aria-label="Profit breakdown"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: rowGap,
        padding: pad,
        background: PROFIT_BG,
        border: `1px solid ${PROFIT_BORDER}`,
        borderRadius: 12,
        fontSize: "0.82rem",
        color: "#475569",
        ...style,
      }}
    >
      <Row label="Base cost" value={fmt(basePrice)} muted />
      <Row label="Selling price" value={fmt(sellingPrice)} bold />
      <Row
        label={`Platform fee (${platformFeePercent}%)`}
        value={`– ${fmt(platformFee)}`}
        muted
        small
      />
      <div
        style={{
          height: 1,
          background: "rgba(22,163,74,0.18)",
          margin: "2px 0",
        }}
      />
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <span
          style={{
            fontWeight: 700,
            color: "#334155",
            fontSize: density === "compact" ? "0.8rem" : "0.88rem",
          }}
        >
          Your profit
        </span>
        <span
          aria-label={`Your profit ${fmt(profit)}`}
          style={{
            color: PROFIT_GREEN,
            fontWeight: 700,
            fontSize: profitSize,
            lineHeight: 1,
            letterSpacing: "-0.01em",
          }}
        >
          {fmt(profit)}
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Internal row helper                                                 */
/* ------------------------------------------------------------------ */
function Row({
  label,
  value,
  muted,
  bold,
  small,
}: {
  label: string;
  value: string;
  muted?: boolean;
  bold?: boolean;
  small?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        fontSize: small ? "0.75rem" : "0.85rem",
      }}
    >
      <span style={{ color: muted ? "#94a3b8" : "#475569" }}>{label}</span>
      <span
        style={{
          color: muted ? "#64748b" : "#1e293b",
          fontWeight: bold ? 700 : 500,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {value}
      </span>
    </div>
  );
}
