/* ------------------------------------------------------------------ *
 *  Product Detail Page persuasion blocks — extracted so the main PDP  *
 *  file (1000+ lines) doesn't keep growing every time we add another  *
 *  trust/conversion element.                                          *
 *                                                                     *
 *  Four small components:                                             *
 *    • PdpTrustRow         — 3-item benefits row under the CTA        *
 *    • PdpWhyBuyCard       — "Why buy this" 3-reason card             *
 *    • PdpSellerCard       — seller block with Visit Store CTA        *
 *    • PdpDetailsAccordion — materials / fit / shipping / refund      *
 *                                                                     *
 *  All inline styles (matches the PDP's existing styling approach).  *
 *  Visual language stays consistent with the rest of the rebranded    *
 *  surfaces (12–16px radii, 1px rgba(15,23,42,0.06) border, purple    *
 *  gradient accents, tabular-numeric prices where applicable).       *
 * ------------------------------------------------------------------ */

import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";

/* ---- Shared palette (keep in sync with onboarding/styles.ts) ---- */
const BRAND_PURPLE = "#7c3aed";
const BRAND_PURPLE_SOFT = "#a855f7";
const SUCCESS_GREEN = "#16a34a";
const CARD_BORDER = "1px solid rgba(15,23,42,0.06)";

/* ============================================================ *
 *  PdpTrustRow                                                 *
 *  Three-up benefits row. Sits directly under the CTAs so      *
 *  doubt-y buyers ("is this site legit?") see the reassurance *
 *  without scrolling.                                          *
 * ============================================================ */

type TrustItem = {
  icon: string;
  title: string;
  description: string;
};

const TRUST_ITEMS: TrustItem[] = [
  {
    icon: "\u{1F512}",
    title: "Secure OZOW checkout",
    description: "Instant EFT, bank-level encryption.",
  },
  {
    icon: "\u{1F69A}",
    title: "Nationwide delivery",
    description: "Ships anywhere in South Africa.",
  },
  {
    icon: "\u{1F504}",
    title: "14-day refund policy",
    description: "Simple returns on every order.",
  },
];

export function PdpTrustRow() {
  return (
    <div
      className="pdp-trust-row"
      role="list"
      aria-label="Shopping assurances"
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(3, 1fr)",
        gap: 10,
        padding: 14,
        background: "#ffffff",
        border: CARD_BORDER,
        borderRadius: 14,
        boxShadow: "0 4px 16px rgba(15,23,42,0.04)",
      }}
    >
      {TRUST_ITEMS.map((item) => (
        <div
          key={item.title}
          role="listitem"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 4,
            padding: "4px 2px",
            textAlign: "left",
          }}
        >
          <div
            aria-hidden
            style={{
              width: 32,
              height: 32,
              borderRadius: 10,
              background: `${BRAND_PURPLE}14`,
              color: BRAND_PURPLE,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1rem",
              marginBottom: 2,
            }}
          >
            {item.icon}
          </div>
          <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#111827", lineHeight: 1.25 }}>
            {item.title}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#6b7280", lineHeight: 1.4 }}>
            {item.description}
          </div>
        </div>
      ))}
      <style>{`
        @media (max-width: 560px) {
          .pdp-trust-row {
            grid-template-columns: 1fr !important;
            gap: 10px !important;
          }
        }
      `}</style>
    </div>
  );
}

/* ============================================================ *
 *  PdpWhyBuyCard                                               *
 *  "Why buy this" — three reasons that speak to the POD value  *
 *  proposition (made to order, quality, supports indie maker).*
 *  Soft green tint so it reads as a positive affirmation block *
 *  rather than a generic trust panel.                          *
 * ============================================================ */

const WHY_BUY: TrustItem[] = [
  {
    icon: "\u{1F58C}\uFE0F",
    title: "Printed on demand",
    description: "Made just for you after you order — no overstock, no waste.",
  },
  {
    icon: "\u2728",
    title: "High-quality print",
    description: "100% ring-spun cotton with DTG direct-to-garment printing.",
  },
  {
    icon: "\u2764\uFE0F",
    title: "Designed by an indie creator",
    description: "You're supporting a real South African designer, not a big brand.",
  },
];

export function PdpWhyBuyCard() {
  return (
    <div
      style={{
        background: "linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)",
        border: "1px solid rgba(22,163,74,0.18)",
        borderRadius: 16,
        padding: 18,
      }}
    >
      <div
        style={{
          fontSize: "0.68rem",
          fontWeight: 700,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: SUCCESS_GREEN,
          marginBottom: 10,
        }}
      >
        Why buy this
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {WHY_BUY.map((item) => (
          <div key={item.title} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
            <div
              aria-hidden
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: "rgba(22,163,74,0.12)",
                color: SUCCESS_GREEN,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "0.95rem",
                flexShrink: 0,
                marginTop: 1,
              }}
            >
              {item.icon}
            </div>
            <div>
              <div style={{ fontSize: "0.88rem", fontWeight: 700, color: "#111827" }}>
                {item.title}
              </div>
              <div style={{ fontSize: "0.78rem", color: "#374151", lineHeight: 1.5, marginTop: 2 }}>
                {item.description}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================ *
 *  PdpSellerCard                                               *
 *  Dedicated seller block — gives sellers a chance to build   *
 *  parasocial trust ("who made this?") beyond the breadcrumb  *
 *  link. Goes AFTER the CTA cluster, not before — doesn't     *
 *  compete with the buy decision.                              *
 * ============================================================ */

type PdpSellerCardProps = {
  storeSlug: string;
  storeName: string;
  /** Optional bio / short description the seller has set on their
   *  storefront. Falls back to a generic trust line when empty. */
  tagline?: string | null;
  /** Primary accent the store is configured with — pulls the "Visit
   *  Store" button into the seller's brand rather than the platform's. */
  accentColor?: string | null;
};

export function PdpSellerCard({ storeSlug, storeName, tagline, accentColor }: PdpSellerCardProps) {
  const accent = accentColor || BRAND_PURPLE;
  const initial = (storeName || storeSlug).charAt(0).toUpperCase();
  const bio = tagline?.trim() || "An independent South African creator building their own brand on Zomieks.";

  return (
    <div
      style={{
        background: "#ffffff",
        border: CARD_BORDER,
        borderRadius: 16,
        padding: 18,
        display: "flex",
        alignItems: "center",
        gap: 14,
        boxShadow: "0 4px 16px rgba(15,23,42,0.04)",
      }}
    >
      <div
        aria-hidden
        style={{
          width: 52,
          height: 52,
          borderRadius: "50%",
          background: `linear-gradient(135deg, ${accent}, ${BRAND_PURPLE_SOFT})`,
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "1.25rem",
          fontWeight: 800,
          flexShrink: 0,
          boxShadow: `0 4px 12px ${accent}38`,
        }}
      >
        {initial}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: "0.68rem",
            fontWeight: 700,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: "#94a3b8",
            marginBottom: 2,
          }}
        >
          Sold by
        </div>
        <div
          style={{
            fontSize: "1rem",
            fontWeight: 800,
            color: "#111827",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {storeName}
        </div>
        <div style={{ fontSize: "0.78rem", color: "#6b7280", lineHeight: 1.4, marginTop: 2 }}>
          {bio}
        </div>
      </div>
      <Link
        to={`/store/${storeSlug}`}
        style={{
          padding: "10px 16px",
          borderRadius: 10,
          border: `1px solid ${accent}`,
          background: `${accent}12`,
          color: accent,
          fontWeight: 700,
          fontSize: "0.82rem",
          textDecoration: "none",
          whiteSpace: "nowrap",
          flexShrink: 0,
          transition: "background 0.15s ease",
        }}
      >
        Visit store {"\u2192"}
      </Link>
    </div>
  );
}

/* ============================================================ *
 *  PdpDetailsAccordion                                         *
 *  Materials / fit / shipping / refund details — each section  *
 *  collapsible so the page doesn't feel heavy, but all content *
 *  is inline (no network fetch, no modal) so buyers can make   *
 *  the decision without leaving the page.                      *
 * ============================================================ */

type Section = {
  id: string;
  title: string;
  icon: string;
  content: ReactNode;
};

const SECTIONS: Section[] = [
  {
    id: "materials",
    title: "Materials & care",
    icon: "\u{1F9F5}",
    content: (
      <>
        <p style={{ margin: 0 }}>
          100% ring-spun cotton, mid-weight 180gsm. Pre-shrunk for a fit
          that lasts beyond the first wash.
        </p>
        <ul style={{ margin: "10px 0 0", paddingLeft: 18, color: "#475569", fontSize: "0.82rem" }}>
          <li>Machine wash cold, inside-out</li>
          <li>Tumble dry low or line dry</li>
          <li>Do not iron directly on the print</li>
        </ul>
      </>
    ),
  },
  {
    id: "fit",
    title: "Fit & sizing",
    icon: "\u{1F4CF}",
    content: (
      <>
        <p style={{ margin: 0 }}>
          Classic unisex fit — not too tight, not too boxy. True to size for
          most bodies. Between sizes? Size up for a relaxed streetwear look
          or stay true for a closer fit.
        </p>
        <p style={{ margin: "10px 0 0", color: "#6b7280", fontSize: "0.78rem" }}>
          Tap <em>Size Guide</em> above the selector for exact measurements.
        </p>
      </>
    ),
  },
  {
    id: "shipping",
    title: "Shipping",
    icon: "\u{1F4E6}",
    content: (
      <>
        <p style={{ margin: 0 }}>
          Every order is printed fresh after you buy, then dispatched from
          South Africa.
        </p>
        <ul style={{ margin: "10px 0 0", paddingLeft: 18, color: "#475569", fontSize: "0.82rem" }}>
          <li>Production: 2{"\u2013"}3 business days</li>
          <li>Delivery: 3{"\u2013"}5 business days nationwide</li>
          <li>Tracking link sent the moment it ships</li>
        </ul>
      </>
    ),
  },
  {
    id: "refund",
    title: "Returns & refunds",
    icon: "\u{1F504}",
    content: (
      <>
        <p style={{ margin: 0 }}>
          Not happy with your order? You have <strong>14 days</strong> from
          delivery to request a refund for manufacturing defects, wrong
          size shipped, or damage in transit.
        </p>
        <p style={{ margin: "10px 0 0", color: "#6b7280", fontSize: "0.78rem" }}>
          Because each item is made to order, we can't accept returns for
          simply changing your mind {"\u2014"} check the size guide before buying.
        </p>
      </>
    ),
  },
];

export function PdpDetailsAccordion() {
  /* One section open at a time — keeps the page compact. Materials opens
   * first because it's the most-asked question on POD stores. */
  const [openId, setOpenId] = useState<string | null>("materials");

  return (
    <div
      style={{
        background: "#ffffff",
        border: CARD_BORDER,
        borderRadius: 16,
        overflow: "hidden",
      }}
    >
      {SECTIONS.map((section, idx) => {
        const isOpen = openId === section.id;
        return (
          <div
            key={section.id}
            style={{
              borderTop: idx === 0 ? "none" : "1px solid rgba(15,23,42,0.06)",
            }}
          >
            <button
              type="button"
              onClick={() => setOpenId(isOpen ? null : section.id)}
              aria-expanded={isOpen}
              aria-controls={`pdp-accordion-${section.id}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                width: "100%",
                padding: "14px 16px",
                border: "none",
                background: isOpen ? "rgba(124,58,237,0.04)" : "transparent",
                cursor: "pointer",
                fontSize: "0.88rem",
                fontWeight: 700,
                color: "#111827",
                textAlign: "left",
                transition: "background 0.15s ease",
              }}
            >
              <span aria-hidden style={{ fontSize: "1rem" }}>{section.icon}</span>
              <span style={{ flex: 1 }}>{section.title}</span>
              <span
                aria-hidden
                style={{
                  fontSize: "0.9rem",
                  color: "#94a3b8",
                  transition: "transform 0.2s ease",
                  transform: isOpen ? "rotate(180deg)" : "none",
                }}
              >
                {"\u25BE"}
              </span>
            </button>
            {isOpen && (
              <div
                id={`pdp-accordion-${section.id}`}
                style={{
                  padding: "0 16px 16px",
                  fontSize: "0.85rem",
                  color: "#334155",
                  lineHeight: 1.6,
                }}
              >
                {section.content}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
