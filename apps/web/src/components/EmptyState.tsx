/**
 * EmptyState — shared component for "nothing to show here yet" surfaces.
 *
 * The codebase already has an `.empty-state-enhanced` CSS class with
 * matching __icon / __title / __desc children. About a dozen pages
 * each re-implement the same JSX shape inline. This component is the
 * one-line wrapper:
 *
 *     <EmptyState
 *       icon="📦"
 *       title="No products yet"
 *       description="Create your first design to start selling."
 *       cta={{ label: "Create your first design", to: "/dashboard/products/design" }}
 *     />
 *
 * Variants
 * --------
 * - default     — full block with icon, title, description, CTA
 * - compact     — smaller padding, used inside cards
 * - inline      — single-line muted text with optional action link
 *
 * `cta` is optional and can be either a route string (rendered as a
 * <Link>) or an `{ onClick }` for in-page actions. Multiple CTAs not
 * supported by design — every empty state should have ONE primary
 * call-to-action.
 */

import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { tokens } from "../styles/tokens";

export type EmptyStateCta =
  | { label: string; to: string; onClick?: undefined }
  | { label: string; onClick: () => void; to?: undefined };

export type EmptyStateProps = {
  /** Emoji or short string. Keep to one glyph so the icon size CSS works. */
  icon?: string;
  /** Headline. Sentence case, no period. */
  title: string;
  /** One-sentence description of why the surface is empty + what comes next. */
  description?: string;
  /** Primary action. Use `to` for a route or `onClick` for in-page actions. */
  cta?: EmptyStateCta;
  /** Optional secondary action (e.g. "Or learn more →"). Same shape. */
  secondaryCta?: EmptyStateCta;
  /** Slot for a custom inset (e.g. profit-example tile in ProductsPage). */
  children?: ReactNode;
  variant?: "default" | "compact" | "inline";
  className?: string;
};

export function EmptyState({
  icon = "📭",
  title,
  description,
  cta,
  secondaryCta,
  children,
  variant = "default",
  className,
}: EmptyStateProps) {
  if (variant === "inline") {
    return (
      <div
        className={className}
        style={{
          padding: `${tokens.spacing.space3} ${tokens.spacing.space4}`,
          color: tokens.colors.textMuted,
          fontSize: "0.85rem",
          display: "inline-flex",
          alignItems: "center",
          gap: tokens.spacing.space2,
        }}
      >
        <span aria-hidden>{icon}</span>
        <span>{title}</span>
        {cta && <CtaLink cta={cta} kind="link" />}
      </div>
    );
  }

  const isCompact = variant === "compact";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={className ? `empty-state-enhanced ${className}` : "empty-state-enhanced"}
      style={{
        textAlign: "center",
        padding: isCompact
          ? `${tokens.spacing.space6} ${tokens.spacing.space4}`
          : undefined,
      }}
      role="status"
    >
      <div className="empty-state-enhanced__icon" style={{ fontSize: isCompact ? "2rem" : undefined }} aria-hidden>
        {icon}
      </div>
      <h3 className="empty-state-enhanced__title">{title}</h3>
      {description && (
        <p className="empty-state-enhanced__desc">{description}</p>
      )}

      {/* Optional inset slot — used by callers that want to drop in a
          profit example / sample product card / etc. between the
          description and the CTAs. */}
      {children && (
        <div style={{ margin: `${tokens.spacing.space4} 0`, display: "flex", justifyContent: "center" }}>
          {children}
        </div>
      )}

      {(cta || secondaryCta) && (
        <div
          style={{
            display: "flex",
            gap: tokens.spacing.space3,
            justifyContent: "center",
            flexWrap: "wrap",
            marginTop: tokens.spacing.space4,
          }}
        >
          {cta && <CtaLink cta={cta} kind="primary" />}
          {secondaryCta && <CtaLink cta={secondaryCta} kind="secondary" />}
        </div>
      )}
    </motion.div>
  );
}

/* ────────────────────────────── helpers ──────────────────────────── */

function CtaLink({ cta, kind }: { cta: EmptyStateCta; kind: "primary" | "secondary" | "link" }) {
  const className =
    kind === "primary"
      ? "btn btn-shimmer"
      : kind === "secondary"
        ? "btn-outline"
        : undefined;

  const inlineLinkStyle: React.CSSProperties =
    kind === "link"
      ? { color: tokens.colors.primary, fontWeight: 700, textDecoration: "none" }
      : {};

  if (cta.to) {
    return (
      <Link to={cta.to} className={className} style={{ textDecoration: "none", ...inlineLinkStyle }}>
        {cta.label}
        {kind === "link" && " →"}
      </Link>
    );
  }
  return (
    <button type="button" onClick={cta.onClick} className={className} style={inlineLinkStyle}>
      {cta.label}
      {kind === "link" && " →"}
    </button>
  );
}
