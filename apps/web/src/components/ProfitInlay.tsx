/**
 * ProfitInlay — small "you keep R___ per sale" badge.
 *
 * The biggest UX upgrade in the whole UI/UX message: every surface
 * that shows a sale price should also show the seller's take. Right
 * now four surfaces compute this independently with slightly different
 * formulas (15 % of markup vs. 15 % of sale price — they had drifted),
 * which is the kind of bug that erodes trust in the whole app.
 *
 * This component is the single source of truth for the maths.
 *
 *     <ProfitInlay basePrice={180} markup={170} />
 *     // → "Sell at R350 · You keep R145"
 *
 * Variants
 * --------
 * - `compact` (default) — one inline pill, sits next to a price.
 * - `block` — two-line block with subtle background, for empty states.
 * - `inline-text` — bare text, no chrome, for inline copy
 *   ("you'll keep R145 per sale").
 *
 * The platform fee defaults to 15 % of MARKUP (not sale price), which
 * matches the public landing-page promise + the FAQ wording. If the
 * caller passes a different rate (e.g. for the Pro plan's 10 %), the
 * component honours it.
 */

import { useMemo } from "react";
import { tokens } from "../styles/tokens";

export type ProfitInlayProps = {
  /** Production cost (the platform's base price). */
  basePrice: number;
  /** Seller's markup on top of the base. */
  markup: number;
  /**
   * Platform fee as a fraction of markup. Defaults to 0.15 (Free plan).
   * Pass 0.10 for Pro-plan sellers; the component will use the passed
   * value verbatim — it doesn't fetch plan info itself.
   */
  feeRate?: number;
  /** Visual variant. */
  variant?: "compact" | "block" | "inline-text";
  /** Optional className passthrough. */
  className?: string;
};

/** Pure compute — exported for tests + callers that want the raw number. */
export function computeProfit(basePrice: number, markup: number, feeRate = 0.15) {
  const salePrice = basePrice + markup;
  const fee = Math.round(markup * feeRate * 100) / 100;
  const youKeep = Math.max(0, markup - fee);
  return { salePrice, fee, youKeep };
}

const fmt = (v: number) => `R${v.toFixed(0)}`;

export function ProfitInlay({
  basePrice,
  markup,
  feeRate = 0.15,
  variant = "compact",
  className,
}: ProfitInlayProps) {
  const { salePrice, youKeep } = useMemo(
    () => computeProfit(basePrice, markup, feeRate),
    [basePrice, markup, feeRate],
  );

  if (variant === "inline-text") {
    return (
      <span className={className} style={{ color: tokens.colors.textSecondary, fontSize: "0.85rem" }}>
        Sell at <strong style={{ color: tokens.colors.textPrimary }}>{fmt(salePrice)}</strong>
        {" · "}
        You keep <strong style={{ color: tokens.colors.success }}>{fmt(youKeep)}</strong>
      </span>
    );
  }

  if (variant === "block") {
    return (
      <div
        className={className}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: tokens.spacing.space4,
          padding: `${tokens.spacing.space2} ${tokens.spacing.space4}`,
          background: tokens.colors.successLight,
          borderRadius: tokens.radius.md,
          border: `1px solid rgba(22, 163, 74, 0.18)`,
        }}
      >
        <span style={{ display: "inline-flex", flexDirection: "column", lineHeight: 1.1 }}>
          <span style={{ fontSize: "0.7rem", color: tokens.colors.textMuted, fontWeight: 600 }}>
            Sale price
          </span>
          <span style={{ fontSize: "1rem", fontWeight: 800, color: tokens.colors.textPrimary }}>
            {fmt(salePrice)}
          </span>
        </span>
        <span aria-hidden style={{ color: tokens.colors.textMuted }}>→</span>
        <span style={{ display: "inline-flex", flexDirection: "column", lineHeight: 1.1 }}>
          <span style={{ fontSize: "0.7rem", color: tokens.colors.textMuted, fontWeight: 600 }}>
            You keep
          </span>
          <span style={{ fontSize: "1rem", fontWeight: 800, color: tokens.colors.success }}>
            {fmt(youKeep)}
          </span>
        </span>
      </div>
    );
  }

  /* compact — single inline pill */
  return (
    <span
      className={className}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "3px 8px",
        borderRadius: tokens.radius.sm,
        background: tokens.colors.successLight,
        border: `1px solid rgba(22, 163, 74, 0.16)`,
        fontSize: "0.75rem",
        fontWeight: 700,
        color: tokens.colors.success,
        whiteSpace: "nowrap",
      }}
      title={`Sale ${fmt(salePrice)} · You keep ${fmt(youKeep)}`}
    >
      <span aria-hidden>💰</span>
      Earn {fmt(youKeep)}/sale
    </span>
  );
}
