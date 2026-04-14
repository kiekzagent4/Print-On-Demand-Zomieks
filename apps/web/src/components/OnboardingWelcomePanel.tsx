/* ------------------------------------------------------------------ *
 *  OnboardingWelcomePanel — shown once at the top of ProductsPage     *
 *  immediately after the seller completes the 5-step onboarding       *
 *  wizard (landing via /dashboard/products?justOnboarded=1).          *
 *                                                                     *
 *  The wizard's celebration screen is the "you just published!"       *
 *  moment. This panel is the next beat — the seller lands on the     *
 *  dashboard with a pinned card that answers three questions fast:    *
 *    • Did my product actually save?  → preview + status line         *
 *    • Where can I show it?           → store link with copy button   *
 *    • What do I do next?             → 3 CTAs                        *
 *                                                                     *
 *  Dismissible with a small close button — once closed, the session   *
 *  doesn't show it again (we don't persist dismissal across sessions  *
 *  because if a seller comes back we want to reinforce the wins).    *
 * ------------------------------------------------------------------ */

import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { useToast } from "./Toast";
import type { Product } from "../types";

type Props = {
  product: Product;
  storeUrl: string;
  onDismiss: () => void;
};

/* Palette — aligned with the onboarding wizard styles.ts so the
 * hand-off from wizard → dashboard feels continuous (same gradient,
 * same success green, same card radius). */
const ONB_GRADIENT = "linear-gradient(135deg, #7c3aed, #a855f7)";
const SUCCESS_GREEN = "#16a34a";

export function OnboardingWelcomePanel({ product, storeUrl, onDismiss }: Props) {
  const { addToast } = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopyUrl = useCallback(() => {
    if (!storeUrl) return;
    navigator.clipboard.writeText(storeUrl).catch(() => {});
    setCopied(true);
    addToast("Store link copied", "success");
    setTimeout(() => setCopied(false), 2000);
  }, [storeUrl, addToast]);

  const handleShareStore = useCallback(() => {
    /* Navigator.share is perfect on mobile (native share sheet). On
     * desktop fall back to copying — the "Share store" label still
     * fits because we tell the user what happened via toast. */
    if (navigator.share && storeUrl) {
      navigator.share({
        title: "My store is live!",
        text: "Just launched my store on Zomieks \u2728",
        url: storeUrl,
      }).catch(() => {
        /* User cancelled or unsupported — do nothing. */
      });
    } else {
      handleCopyUrl();
    }
  }, [storeUrl, handleCopyUrl]);

  /* Product preview image: prefer the rendered mockup, fall back to
   * the raw design PNG, then a product-colour swatch placeholder. */
  const previewSrc =
    product.mockupImageUrlFront ||
    product.designImageUrl ||
    null;

  return (
    <section
      role="region"
      aria-label="Onboarding success"
      style={{
        position: "relative",
        background: "linear-gradient(135deg, #faf5ff 0%, #fff 100%)",
        border: "1px solid rgba(124, 58, 237, 0.16)",
        borderRadius: 16,
        padding: 20,
        marginBottom: 20,
        boxShadow: "0 12px 32px rgba(124, 58, 237, 0.1)",
      }}
    >
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss welcome panel"
        title="Dismiss"
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          width: 28,
          height: 28,
          borderRadius: "50%",
          border: "none",
          background: "rgba(15, 23, 42, 0.04)",
          color: "#64748b",
          cursor: "pointer",
          fontSize: "0.9rem",
          lineHeight: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transition: "background 0.15s ease",
        }}
        onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(15, 23, 42, 0.08)"; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(15, 23, 42, 0.04)"; }}
      >
        {"\u2715"}
      </button>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "auto 1fr",
          gap: 20,
          alignItems: "center",
        }}
      >
        {/* ---- Product preview tile ---- */}
        <div
          style={{
            width: 120,
            height: 120,
            borderRadius: 12,
            background: product.tshirtColor || "#f3f4f6",
            border: "1px solid rgba(15, 23, 42, 0.08)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
            flexShrink: 0,
          }}
        >
          {previewSrc ? (
            <img
              src={previewSrc}
              alt={product.name || "Your first product"}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <span
              style={{
                fontSize: "0.72rem",
                fontWeight: 600,
                color: "#6b7280",
                textAlign: "center",
                padding: 8,
              }}
            >
              {product.name || "Your product"}
            </span>
          )}
        </div>

        {/* ---- Copy + store link + CTAs ---- */}
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "3px 10px",
              borderRadius: 999,
              background: "rgba(22, 163, 74, 0.1)",
              color: SUCCESS_GREEN,
              fontSize: "0.72rem",
              fontWeight: 700,
              letterSpacing: "0.02em",
              marginBottom: 8,
            }}
          >
            <span aria-hidden>{"\u2713"}</span> Live
          </div>

          <h2
            style={{
              margin: 0,
              fontSize: "1.35rem",
              fontWeight: 800,
              color: "#111827",
              letterSpacing: "-0.01em",
              lineHeight: 1.2,
            }}
          >
            Your first product is live!
          </h2>
          <p
            style={{
              margin: "6px 0 14px",
              color: "#6b7280",
              fontSize: "0.9rem",
              lineHeight: 1.45,
            }}
          >
            It's on your store right now. Share the link, or head to the
            website builder to customise the look.
          </p>

          {/* Store URL pill */}
          {storeUrl && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "8px 12px",
                background: "#fff",
                border: "1px solid rgba(15, 23, 42, 0.08)",
                borderRadius: 10,
                marginBottom: 12,
                maxWidth: 520,
              }}
            >
              <span
                aria-hidden
                style={{ color: "#94a3b8", fontSize: "0.85rem" }}
              >
                {"\u{1F517}"}
              </span>
              <span
                style={{
                  flex: 1,
                  fontSize: "0.82rem",
                  color: "#374151",
                  fontFamily: "ui-monospace, SFMono-Regular, monospace",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {storeUrl}
              </span>
              <button
                type="button"
                onClick={handleCopyUrl}
                style={{
                  padding: "6px 12px",
                  borderRadius: 8,
                  border: "1px solid rgba(15, 23, 42, 0.08)",
                  background: copied ? SUCCESS_GREEN : "#f9fafb",
                  color: copied ? "#fff" : "#374151",
                  fontWeight: 600,
                  fontSize: "0.76rem",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  transition: "all 0.15s ease",
                }}
              >
                {copied ? "Copied!" : "Copy"}
              </button>
            </div>
          )}

          {/* CTAs — three buttons, wrap to a column on mobile */}
          <div
            style={{
              display: "flex",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={handleShareStore}
              style={{
                padding: "10px 16px",
                borderRadius: 10,
                border: "none",
                background: ONB_GRADIENT,
                color: "#fff",
                fontWeight: 700,
                fontSize: "0.85rem",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                boxShadow: "0 6px 16px rgba(124, 58, 237, 0.25)",
              }}
            >
              <span aria-hidden>{"\u{1F4E4}"}</span> Share store
            </button>
            <Link
              to="/dashboard/products/design"
              style={{
                padding: "10px 16px",
                borderRadius: 10,
                border: "1px solid rgba(15, 23, 42, 0.08)",
                background: "#fff",
                color: "#1e293b",
                fontWeight: 600,
                fontSize: "0.85rem",
                cursor: "pointer",
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <span aria-hidden>{"\u2795"}</span> Create another product
            </Link>
            <Link
              to="/dashboard/storefront"
              style={{
                padding: "10px 16px",
                borderRadius: 10,
                border: "1px solid rgba(15, 23, 42, 0.08)",
                background: "#fff",
                color: "#1e293b",
                fontWeight: 600,
                fontSize: "0.85rem",
                cursor: "pointer",
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <span aria-hidden>{"\u{1F3A8}"}</span> Open website builder
            </Link>
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 640px) {
          [role="region"][aria-label="Onboarding success"] > div:last-of-type {
            grid-template-columns: 1fr !important;
            text-align: center;
          }
          [role="region"][aria-label="Onboarding success"] > div:last-of-type > div:first-child {
            margin: 0 auto;
          }
        }
      `}</style>
    </section>
  );
}
