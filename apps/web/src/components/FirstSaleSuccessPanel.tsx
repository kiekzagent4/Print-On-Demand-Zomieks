/**
 * FirstSaleSuccessPanel — opinionated "what to do next" panel for sellers.
 *
 * Shown at the two highest-leverage moments in the journey:
 *   1. OverviewPage — when a seller has at least one published product but
 *      zero sales in the last 30 days. Replaces the empty zero-stat cards
 *      so the dashboard greets them with momentum, not failure.
 *   2. ProductsPage — inline at the top right after a product transitions
 *      to status === "published", so the dopamine moment is captured.
 *
 * The panel makes ONE promise: do these three things and you have a real
 * chance at your first sale this week. Every other surface defers.
 */

import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ShareKit } from "./ShareKit";
import { tokens } from "../styles/tokens";

export type FirstSaleSuccessPanelProps = {
  /** Storefront name shown in the share captions. */
  storeName: string;
  /** Public storefront URL — what gets pasted into TikTok/WhatsApp. */
  storeUrl: string;
  /** Optional first product the seller can use as a sample-order target. */
  firstProductId?: string;
  /** Optional callback when the user dismisses the panel. */
  onDismiss?: () => void;
  /** Headline override for context-specific copy. */
  variant?: "fresh-publish" | "no-sales-yet";
};

export function FirstSaleSuccessPanel({
  storeName,
  storeUrl,
  firstProductId,
  onDismiss,
  variant = "no-sales-yet",
}: FirstSaleSuccessPanelProps) {
  const heading =
    variant === "fresh-publish"
      ? "🎉 Your product is live"
      : "🚀 You're one share away from your first sale";

  const subhead =
    variant === "fresh-publish"
      ? `${storeName} is now reachable to anyone with the link. Here's exactly what gets the first order.`
      : `Your store is open and ready. Most first sales come from a single TikTok or one WhatsApp status. Try this:`;

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      style={{
        position: "relative",
        background: "linear-gradient(135deg, #faf5ff 0%, #ecfeff 100%)",
        border: "1px solid #e9d5ff",
        borderRadius: 18,
        padding: 22,
        marginBottom: "var(--space-6)",
      }}
    >
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            width: 28,
            height: 28,
            borderRadius: 999,
            border: "none",
            background: "rgba(15,23,42,0.05)",
            color: tokens.colors.textMuted,
            cursor: "pointer",
            fontSize: "1rem",
            fontWeight: 700,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          ×
        </button>
      )}

      <div style={{ marginBottom: 16 }}>
        <h2
          style={{
            margin: "0 0 4px",
            fontSize: "1.15rem",
            fontWeight: 800,
            color: tokens.colors.textPrimary,
            lineHeight: 1.25,
          }}
        >
          {heading}
        </h2>
        <p style={{ margin: 0, fontSize: "0.88rem", color: tokens.colors.textSecondary, lineHeight: 1.5 }}>
          {subhead}
        </p>
      </div>

      {/* Three numbered actions — opinionated, in priority order */}
      <ol
        className="first-sale-steps"
        style={{
          margin: 0,
          padding: 0,
          listStyle: "none",
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <Step
          n={1}
          title="Share your store today"
          body="Most first sales come from your own audience. Skip the hashtag obsession — just post once."
        />
        <Step
          n={2}
          title="Order a sample for yourself"
          body="Wear it once, post a clip in it. Real photos sell 3× more than mockups."
          to={firstProductId ? `/checkout?sample=1&productId=${firstProductId}` : "/dashboard/products"}
          cta="Order a sample"
        />
        <Step
          n={3}
          title="Tell 3 group chats"
          body="WhatsApp groups close more sales than TikTok in week one. Send the message, then go quiet."
        />
      </ol>

      <ShareKit url={storeUrl} brand={storeName} />

      <p
        style={{
          margin: "14px 0 0",
          fontSize: "0.78rem",
          color: tokens.colors.textMuted,
          textAlign: "center",
        }}
      >
        Already shared? <Link to="/dashboard/analytics" style={{ color: tokens.colors.primary, fontWeight: 700, textDecoration: "none" }}>Check store traffic →</Link>
      </p>

      {/* Mobile: stack the three steps */}
      <style>{`
        @media (max-width: 720px) {
          .first-sale-steps {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </motion.section>
  );
}

function Step({
  n,
  title,
  body,
  to,
  cta,
}: {
  n: number;
  title: string;
  body: string;
  to?: string;
  cta?: string;
}) {
  return (
    <li
      style={{
        background: "#fff",
        borderRadius: 12,
        padding: 14,
        border: "1px solid rgba(15,23,42,0.05)",
        boxShadow: "0 2px 6px rgba(15,23,42,0.03)",
        display: "flex",
        flexDirection: "column",
        gap: 6,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span
          style={{
            width: 22,
            height: 22,
            borderRadius: "50%",
            background: tokens.colors.primary,
            color: "#fff",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "0.72rem",
            fontWeight: 800,
          }}
        >
          {n}
        </span>
        <span style={{ fontSize: "0.88rem", fontWeight: 700, color: tokens.colors.textPrimary }}>{title}</span>
      </div>
      <p style={{ margin: 0, fontSize: "0.78rem", color: tokens.colors.textMuted, lineHeight: 1.5 }}>{body}</p>
      {to && cta && (
        <Link
          to={to}
          style={{
            marginTop: 4,
            fontSize: "0.78rem",
            fontWeight: 700,
            color: tokens.colors.primary,
            textDecoration: "none",
          }}
        >
          {cta} →
        </Link>
      )}
    </li>
  );
}
