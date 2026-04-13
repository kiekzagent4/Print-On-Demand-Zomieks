/**
 * SalesPage — read-only feed of customer orders for the current seller.
 *
 * NOT a fulfillment surface. Sellers don't print or ship; admins and
 * printing partners own the pipeline. This page exists so a seller can
 * answer two questions at a glance:
 *
 *   1. What did I sell?
 *   2. What did I make?
 *
 * Status is shown but never actionable. The buyer's tracking number is
 * surfaced when admin marks an order shipped, so the seller can answer
 * a buyer's "where's my order?" DM by forwarding the link instead of
 * pinging support.
 */

import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { API_BASE, authFetch } from "../../lib/api";
import { tokens } from "../../styles/tokens";
import { EmptyState } from "../../components/EmptyState";

type SaleRow = {
  id: string;
  order_ref: string;
  product_id: string;
  product_name: string | null;
  tshirt_size: string | null;
  tshirt_color: string | null;
  quantity: number;
  subtotal: number;
  platform_fee: number;
  seller_amount: number;
  status: string;
  fulfillment_status: string;
  tracking_number: string | null;
  courier: string | null;
  buyer_email: string;
  created_at: string;
};

type SalesResponse = {
  sales: SaleRow[];
  nextCursor: string | null;
  totals: { totalOrders: number; totalEarnings: number; grossSales: number };
};

const STATUS_FILTERS: { id: string; label: string }[] = [
  { id: "all", label: "All" },
  { id: "paid", label: "Paid" },
  { id: "shipped", label: "Shipped" },
  { id: "delivered", label: "Delivered" },
  { id: "refunded", label: "Refunded" },
];

/** Maps a backend status to a friendly label + colour band. */
function describeStatus(status: string, fulfillment: string): { label: string; colour: string; bg: string } {
  if (status === "refunded") return { label: "Refunded", colour: "#92400e", bg: "#fef3c7" };
  if (fulfillment === "delivered" || status === "delivered") return { label: "Delivered", colour: "#065f46", bg: "#d1fae5" };
  if (fulfillment === "shipped" || status === "shipped") return { label: "Shipped", colour: "#1e40af", bg: "#dbeafe" };
  if (fulfillment === "printing") return { label: "Printing", colour: "#5b21b6", bg: "#ede9fe" };
  if (status === "paid" || status === "completed") return { label: "Paid", colour: "#065f46", bg: "#d1fae5" };
  if (status === "pending_payment") return { label: "Awaiting payment", colour: "#92400e", bg: "#fef3c7" };
  return { label: status, colour: tokens.colors.textMuted, bg: tokens.colors.surfaceHover };
}

const fmtZAR = (v: number) => `R${v.toFixed(2)}`;
const fmtDate = (s: string) => {
  const d = new Date(s);
  return d.toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });
};

export function SalesPage() {
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [totals, setTotals] = useState({ totalOrders: 0, totalEarnings: 0, grossSales: 0 });
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (filter: string, cursor: string | null) => {
    const setter = cursor ? setLoadingMore : setLoading;
    setter(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filter !== "all") params.set("status", filter);
      if (cursor) params.set("cursor", cursor);
      const res = await authFetch(`${API_BASE}/seller/sales?${params}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as SalesResponse;
      setSales((prev) => (cursor ? [...prev, ...data.sales] : data.sales));
      setNextCursor(data.nextCursor);
      setTotals(data.totals);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load sales");
    } finally {
      setter(false);
    }
  }, []);

  useEffect(() => { void load(statusFilter, null); }, [load, statusFilter]);

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Sales</h1>
        <p className="page-header__subtitle">
          Every order placed for your products. Read-only — printing and shipping are
          handled for you. You can forward tracking numbers to buyers if they ask.
        </p>
      </div>

      {/* ── Lifetime totals ── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: tokens.spacing.space4,
          marginBottom: tokens.spacing.space6,
        }}
      >
        <TotalTile label="Orders sold" value={String(totals.totalOrders)} accent={tokens.colors.indigo} />
        <TotalTile label="Gross sales" value={fmtZAR(totals.grossSales)} accent={tokens.colors.primary} />
        <TotalTile label="You earned" value={fmtZAR(totals.totalEarnings)} accent={tokens.colors.success} highlight />
      </div>

      {/* ── Status filter pills ── */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: tokens.spacing.space4 }}>
        {STATUS_FILTERS.map((f) => {
          const active = statusFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              style={{
                padding: "6px 14px",
                borderRadius: tokens.radius.full,
                border: "1px solid",
                borderColor: active ? "transparent" : tokens.colors.border,
                background: active ? "linear-gradient(135deg, #7c3aed, #a855f7)" : tokens.colors.surfaceHover,
                color: active ? tokens.colors.textInverse : tokens.colors.textSecondary,
                fontWeight: 700,
                fontSize: "0.78rem",
                cursor: "pointer",
                transition: "background 150ms ease, color 150ms ease",
              }}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div role="alert" style={{ background: "#fef2f2", color: "#b91c1c", padding: "10px 14px", borderRadius: tokens.radius.md, marginBottom: tokens.spacing.space4, border: "1px solid #fecaca", fontWeight: 600 }}>
          {error}
        </div>
      )}

      {/* ── List ── */}
      {loading ? (
        <SkeletonRows />
      ) : sales.length === 0 ? (
        <SalesEmptyState filter={statusFilter} />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: tokens.spacing.space2 }}>
          {sales.map((sale, i) => (
            <SaleRowCard key={sale.id} sale={sale} delay={Math.min(i, 8) * 0.03} />
          ))}

          {nextCursor && (
            <div style={{ display: "flex", justifyContent: "center", marginTop: tokens.spacing.space4 }}>
              <button
                type="button"
                className="btn-outline"
                onClick={() => void load(statusFilter, nextCursor)}
                disabled={loadingMore}
                style={{ padding: "10px 22px" }}
              >
                {loadingMore ? "Loading…" : "Load more"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Mobile reflow — desktop is the 3-col grid; under 640 px the
          row stacks vertically with earnings + status side-by-side at
          the bottom so the price + state are still scannable without
          scrolling horizontally. */}
      <style>{`
        .sales-row__grid {
          display: grid;
          grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) auto;
          gap: 16px;
          align-items: center;
        }
        @media (max-width: 640px) {
          .sales-row__grid {
            grid-template-columns: 1fr auto;
            grid-template-areas: "info status" "earn earn";
            row-gap: 12px;
          }
          .sales-row__info   { grid-area: info; }
          .sales-row__status { grid-area: status; align-self: start; }
          .sales-row__earn {
            grid-area: earn;
            align-items: flex-start !important;
            border-top: 1px solid rgba(15, 23, 42, 0.06);
            padding-top: 10px;
          }
        }
      `}</style>
    </>
  );
}

/* ───────────────────────── helpers ─────────────────────────── */

function TotalTile({ label, value, accent, highlight }: { label: string; value: string; accent: string; highlight?: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      style={{
        background: tokens.colors.surface,
        borderRadius: tokens.radius.lg,
        border: `1px solid ${tokens.colors.borderLight}`,
        padding: `${tokens.spacing.space4} ${tokens.spacing.space5}`,
        boxShadow: highlight ? tokens.shadow.md : tokens.shadow.sm,
      }}
    >
      <div style={{ fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.08em", color: tokens.colors.textMuted, fontWeight: 700 }}>
        {label}
      </div>
      <div style={{ marginTop: 6, fontSize: "1.6rem", fontWeight: 800, color: accent, lineHeight: 1.1 }}>
        {value}
      </div>
    </motion.div>
  );
}

function SaleRowCard({ sale, delay }: { sale: SaleRow; delay: number }) {
  const status = describeStatus(sale.status, sale.fulfillment_status);
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay }}
      className="sales-row"
      style={{
        background: tokens.colors.surface,
        border: `1px solid ${tokens.colors.borderLight}`,
        borderRadius: tokens.radius.lg,
        padding: tokens.spacing.space4,
      }}
    >
      <div className="sales-row__grid">
      {/* LEFT — product + buyer + ref */}
      <div className="sales-row__info" style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 700, color: tokens.colors.textPrimary, fontSize: "0.95rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {sale.product_name || "Untitled product"}
        </div>
        <div style={{ marginTop: 2, fontSize: "0.78rem", color: tokens.colors.textMuted }}>
          Order <Link to={`/track-order?ref=${encodeURIComponent(sale.order_ref)}`} style={{ color: tokens.colors.primary, textDecoration: "none", fontWeight: 600 }}>{sale.order_ref}</Link>
          {" · "}qty {sale.quantity}
          {sale.tshirt_size && ` · ${sale.tshirt_size}`}
          {" · "}{fmtDate(sale.created_at)}
        </div>
        <div style={{ marginTop: 2, fontSize: "0.74rem", color: tokens.colors.textMuted }}>
          Buyer: {sale.buyer_email}
        </div>
        {sale.tracking_number && (
          <div style={{ marginTop: 4, fontSize: "0.74rem", color: tokens.colors.textSecondary }}>
            🚚 {sale.courier || "Tracked"} · <span style={{ fontFamily: "ui-monospace, monospace" }}>{sale.tracking_number}</span>
          </div>
        )}
      </div>

      {/* MIDDLE — earnings */}
      <div className="sales-row__earn" style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", lineHeight: 1.2 }}>
        <span style={{ fontSize: "0.68rem", color: tokens.colors.textMuted, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>
          You earned
        </span>
        <span style={{ fontSize: "1.05rem", fontWeight: 800, color: tokens.colors.success }}>
          {fmtZAR(sale.seller_amount)}
        </span>
        <span style={{ fontSize: "0.7rem", color: tokens.colors.textMuted }}>
          of {fmtZAR(sale.subtotal)} sale
        </span>
      </div>

      {/* RIGHT — status pill */}
      <span
        className="sales-row__status"
        style={{
          padding: "5px 12px",
          borderRadius: tokens.radius.full,
          background: status.bg,
          color: status.colour,
          fontSize: "0.74rem",
          fontWeight: 700,
          whiteSpace: "nowrap",
        }}
      >
        {status.label}
      </span>
      </div>
    </motion.div>
  );
}

function SkeletonRows() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: tokens.spacing.space2 }}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          style={{
            height: 80,
            borderRadius: tokens.radius.lg,
            background: `linear-gradient(90deg, ${tokens.colors.borderLight} 25%, ${tokens.colors.surfaceHover} 50%, ${tokens.colors.borderLight} 75%)`,
            backgroundSize: "200% 100%",
            animation: "ana-shimmer 1.4s infinite",
          }}
        />
      ))}
    </div>
  );
}

/* Local rename so the JSX call site below reads naturally — internally
   delegates to the shared EmptyState. */
function SalesEmptyState({ filter }: { filter: string }) {
  const isAll = filter === "all";
  return (
    <EmptyState
      icon="🛍️"
      title={isAll ? "No sales yet" : `No ${filter} orders yet`}
      description={
        isAll
          ? "Once a buyer purchases one of your products, the order will appear here with your earnings and a tracking link you can forward."
          : "Try changing the status filter, or check back once your buyers' orders move through fulfillment."
      }
      cta={isAll ? { label: "Manage products", to: "/dashboard/products" } : undefined}
    />
  );
}
