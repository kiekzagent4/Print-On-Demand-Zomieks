import { useState, useEffect, useCallback, memo } from "react";

/* ------------------------------------------------------------------ *
 *  ExitIntentModal — triggers when mouse leaves viewport (top edge)   *
 *  Item 7: Exit-intent offer to reduce bounce                         *
 * ------------------------------------------------------------------ */

interface ExitIntentModalProps {
  /** Title shown in modal */
  title?: string;
  /** Message shown below title */
  message?: string;
  /** CTA button text */
  ctaText?: string;
  /** Handler when user clicks CTA */
  onCtaClick?: () => void;
  /** LocalStorage key — prevents showing again this session */
  storageKey?: string;
  /** Disable auto-trigger (for testing) */
  disabled?: boolean;
}

export const ExitIntentModal = memo(function ExitIntentModal({
  title = "Wait! Before you go…",
  message = "Get 10% off your first order. Use code WELCOME10 at checkout.",
  ctaText = "Keep Shopping",
  onCtaClick,
  storageKey = "zomieks_exit_shown",
  disabled = false,
}: ExitIntentModalProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (disabled) return;
    if (sessionStorage.getItem(storageKey)) return;

    const handleMouseLeave = (e: MouseEvent) => {
      if (e.clientY > 0) return; // only fire at top edge
      sessionStorage.setItem(storageKey, "1");
      setOpen(true);
    };

    // Wait 5 seconds before arming — avoid firing on page transitions
    const timer = setTimeout(() => {
      document.addEventListener("mouseleave", handleMouseLeave);
    }, 5000);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, [storageKey, disabled]);

  if (!open) return null;

  const handleClose = () => setOpen(false);
  const handleCta = () => { onCtaClick?.(); setOpen(false); };

  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
      style={{
        position: "fixed", inset: 0, zIndex: 9998,
        background: "rgba(0,0,0,0.7)", display: "flex",
        alignItems: "center", justifyContent: "center",
        animation: "fadeIn 0.25s ease",
      }}
    >
      <div style={{
        background: "#fff", borderRadius: 16, padding: "2rem 2.5rem",
        maxWidth: 440, width: "90%", textAlign: "center",
        boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
        animation: "scaleIn 0.3s ease",
      }}>
        <button type="button" onClick={handleClose}
          style={{
            position: "absolute", top: 12, right: 16,
            background: "none", border: "none", cursor: "pointer",
            color: "#94a3b8", fontSize: "1.2rem",
          }}>✕</button>
        <div style={{ fontSize: "2.5rem", marginBottom: "1rem" }}>💜</div>
        <h2 style={{ fontSize: "1.4rem", fontWeight: 800, marginBottom: "0.5rem", color: "#1e293b" }}>
          {title}
        </h2>
        <p style={{ color: "#64748b", fontSize: "0.95rem", lineHeight: 1.5, marginBottom: "1.5rem" }}>
          {message}
        </p>
        <button type="button" onClick={handleCta}
          style={{
            background: "linear-gradient(135deg, #7b2cbf, #6366f1)",
            color: "#fff", border: "none", borderRadius: 12,
            padding: "0.75rem 2rem", fontSize: "0.95rem", fontWeight: 700,
            cursor: "pointer", boxShadow: "0 4px 16px rgba(123,44,191,0.3)",
          }}>
          {ctaText}
        </button>
      </div>
      <style>{`
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes scaleIn { from { transform: scale(0.9); opacity: 0; } to { transform: scale(1); opacity: 1; } }
      `}</style>
    </div>
  );
});

/* ------------------------------------------------------------------ *
 *  RecentlyViewed — buyer's recent product browsing history            *
 *  Item 15: Privacy-compliant (localStorage only, no server tracking) *
 * ------------------------------------------------------------------ */

interface RecentProduct {
  productId: string;
  name: string;
  mockupUrl: string;
  price: number;
  viewedAt: number;
}

const RECENT_KEY = "zomieks_recently_viewed";
const MAX_RECENT = 10;

export function trackProductView(product: Omit<RecentProduct, "viewedAt">): void {
  try {
    const existing = getRecentProducts();
    const filtered = existing.filter((p) => p.productId !== product.productId);
    const updated: RecentProduct[] = [
      { ...product, viewedAt: Date.now() },
      ...filtered,
    ].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(updated));
  } catch { /* storage full or disabled */ }
}

export function getRecentProducts(): RecentProduct[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
  } catch { return []; }
}

export function clearRecentProducts(): void {
  localStorage.removeItem(RECENT_KEY);
}

interface RecentlyViewedProps {
  currentProductId?: string; // exclude current product from list
  onProductClick: (productId: string) => void;
  maxShown?: number;
}

export const RecentlyViewed = memo(function RecentlyViewed({
  currentProductId, onProductClick, maxShown = 6,
}: RecentlyViewedProps) {
  const [products, setProducts] = useState<RecentProduct[]>([]);

  useEffect(() => {
    const recent = getRecentProducts().filter((p) => p.productId !== currentProductId);
    setProducts(recent.slice(0, maxShown));
  }, [currentProductId, maxShown]);

  if (products.length === 0) return null;

  return (
    <div style={{ padding: "2rem 0" }}>
      <h3 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: "1rem", color: "#1e293b" }}>
        Recently Viewed
      </h3>
      <div style={{
        display: "grid",
        gridTemplateColumns: `repeat(auto-fit, minmax(140px, 1fr))`,
        gap: "1rem",
      }}>
        {products.map((p) => (
          <button
            key={p.productId}
            type="button"
            onClick={() => onProductClick(p.productId)}
            style={{
              background: "#fff", border: "1px solid #e5e7eb",
              borderRadius: 12, padding: 0, cursor: "pointer",
              textAlign: "left", transition: "transform 0.15s, box-shadow 0.15s",
              overflow: "hidden",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = "translateY(-2px)";
              e.currentTarget.style.boxShadow = "0 4px 12px rgba(0,0,0,0.08)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "none";
            }}
          >
            <div style={{ aspectRatio: "1", background: "#f3f4f6", overflow: "hidden" }}>
              {p.mockupUrl && (
                <img src={p.mockupUrl} alt={p.name}
                  style={{ width: "100%", height: "100%", objectFit: "contain" }}
                  loading="lazy" />
              )}
            </div>
            <div style={{ padding: "0.5rem 0.75rem" }}>
              <div style={{
                fontSize: "0.78rem", fontWeight: 600, color: "#1e293b",
                overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
              }}>
                {p.name}
              </div>
              <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#7b2cbf" }}>
                R{p.price.toFixed(2)}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------ *
 *  SizeChart — fit guide with "what size am I?" calculator            *
 *  Item 9: Reduces return rate by helping buyers pick the right size  *
 * ------------------------------------------------------------------ */

export interface SizeChartRow {
  size: string; // "S", "M", "L", "XL", "2XL"
  chestMm: [number, number]; // [min, max] in mm
  lengthMm: number; // body length
  sleeveMm?: number;
}

interface SizeChartProps {
  rows: SizeChartRow[];
  unit?: "cm" | "in";
}

export const SizeChart = memo(function SizeChart({ rows, unit = "cm" }: SizeChartProps) {
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [recommendation, setRecommendation] = useState<string | null>(null);

  const convertMm = (mm: number): string => {
    if (unit === "in") return (mm / 25.4).toFixed(1);
    return (mm / 10).toFixed(1);
  };

  const calculateSize = useCallback(() => {
    const h = parseFloat(height);
    const w = parseFloat(weight);
    if (!h || !w) return;

    // Simple BMI-adjusted chest estimate (rough but useful)
    // Chest ≈ weight-derived + height adjustment
    const estimatedChestCm = (w * 0.55) + (h * 0.1);

    // Find best matching size
    let bestSize = rows[0].size;
    let smallestDelta = Infinity;
    for (const row of rows) {
      const midChestCm = ((row.chestMm[0] + row.chestMm[1]) / 2) / 10;
      const delta = Math.abs(midChestCm - estimatedChestCm);
      if (delta < smallestDelta) {
        smallestDelta = delta;
        bestSize = row.size;
      }
    }
    setRecommendation(bestSize);
  }, [height, weight, rows]);

  return (
    <div style={{
      background: "#fff", borderRadius: 12, padding: "1.5rem",
      border: "1px solid #e5e7eb",
    }}>
      <h3 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: "1rem" }}>
        Size & Fit Guide
      </h3>

      {/* Size table */}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
            <th style={{ textAlign: "left", padding: "0.5rem", fontWeight: 700 }}>Size</th>
            <th style={{ textAlign: "left", padding: "0.5rem", fontWeight: 700 }}>Chest ({unit})</th>
            <th style={{ textAlign: "left", padding: "0.5rem", fontWeight: 700 }}>Length ({unit})</th>
            {rows.some((r) => r.sleeveMm) && (
              <th style={{ textAlign: "left", padding: "0.5rem", fontWeight: 700 }}>Sleeve ({unit})</th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.size}
              style={{
                borderBottom: "1px solid #f3f4f6",
                background: recommendation === row.size ? "#ede9fe" : undefined,
              }}
            >
              <td style={{ padding: "0.5rem", fontWeight: 600 }}>{row.size}</td>
              <td style={{ padding: "0.5rem" }}>
                {convertMm(row.chestMm[0])} - {convertMm(row.chestMm[1])}
              </td>
              <td style={{ padding: "0.5rem" }}>{convertMm(row.lengthMm)}</td>
              {row.sleeveMm && <td style={{ padding: "0.5rem" }}>{convertMm(row.sleeveMm)}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Size calculator */}
      <div style={{
        marginTop: "1.5rem", padding: "1rem", background: "#f8fafc",
        borderRadius: 8, border: "1px solid #e5e7eb",
      }}>
        <div style={{ fontSize: "0.85rem", fontWeight: 700, marginBottom: "0.75rem" }}>
          What size am I?
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: "0.5rem", alignItems: "end" }}>
          <div>
            <label style={{ fontSize: "0.7rem", color: "#64748b", display: "block" }}>
              Height (cm)
            </label>
            <input
              type="number"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              placeholder="170"
              style={{
                width: "100%", padding: "0.4rem 0.6rem", fontSize: "0.85rem",
                border: "1px solid #d1d5db", borderRadius: 6,
              }}
            />
          </div>
          <div>
            <label style={{ fontSize: "0.7rem", color: "#64748b", display: "block" }}>
              Weight (kg)
            </label>
            <input
              type="number"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="70"
              style={{
                width: "100%", padding: "0.4rem 0.6rem", fontSize: "0.85rem",
                border: "1px solid #d1d5db", borderRadius: 6,
              }}
            />
          </div>
          <button
            type="button"
            onClick={calculateSize}
            style={{
              background: "#7b2cbf", color: "#fff", border: "none",
              borderRadius: 6, padding: "0.4rem 1rem", fontSize: "0.85rem",
              fontWeight: 600, cursor: "pointer",
            }}
          >
            Calculate
          </button>
        </div>
        {recommendation && (
          <div style={{ marginTop: "0.75rem", padding: "0.5rem", background: "#ede9fe", borderRadius: 6, fontSize: "0.85rem" }}>
            Recommended size: <strong>{recommendation}</strong> (based on your measurements — individual fit may vary)
          </div>
        )}
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------ *
 *  ProductQA — public questions & answers on PDP                      *
 *  Item 10: SEO-boosting Q&A section                                  *
 * ------------------------------------------------------------------ */

export interface QAItem {
  id: string;
  question: string;
  answer: string | null;
  askedBy: string; // display name
  askedAt: number; // timestamp
  answeredAt?: number;
  helpful: number;
}

interface ProductQAProps {
  items: QAItem[];
  onAsk: (question: string) => void;
  onMarkHelpful: (id: string) => void;
  canAskQuestion?: boolean;
}

export const ProductQA = memo(function ProductQA({
  items, onAsk, onMarkHelpful, canAskQuestion = true,
}: ProductQAProps) {
  const [showForm, setShowForm] = useState(false);
  const [question, setQuestion] = useState("");

  const handleSubmit = () => {
    if (!question.trim()) return;
    onAsk(question.trim());
    setQuestion("");
    setShowForm(false);
  };

  return (
    <div style={{ padding: "2rem 0", borderTop: "1px solid #e5e7eb" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "#1e293b" }}>
          Questions & Answers ({items.length})
        </h3>
        {canAskQuestion && !showForm && (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            style={{
              background: "#7b2cbf", color: "#fff", border: "none",
              borderRadius: 8, padding: "0.5rem 1rem", fontSize: "0.85rem",
              fontWeight: 600, cursor: "pointer",
            }}
          >
            Ask a Question
          </button>
        )}
      </div>

      {/* Ask form */}
      {showForm && (
        <div style={{
          background: "#f8fafc", padding: "1rem", borderRadius: 8,
          marginBottom: "1.5rem", border: "1px solid #e5e7eb",
        }}>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="What would you like to know about this product?"
            rows={3}
            maxLength={300}
            style={{
              width: "100%", padding: "0.5rem", fontSize: "0.9rem",
              border: "1px solid #d1d5db", borderRadius: 6, fontFamily: "inherit",
              resize: "vertical",
            }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: "0.5rem", alignItems: "center" }}>
            <span style={{ fontSize: "0.7rem", color: "#94a3b8" }}>
              {question.length}/300 · The seller will be notified
            </span>
            <div>
              <button
                type="button"
                onClick={() => { setShowForm(false); setQuestion(""); }}
                style={{
                  background: "transparent", color: "#64748b", border: "1px solid #d1d5db",
                  borderRadius: 6, padding: "0.4rem 0.8rem", fontSize: "0.8rem",
                  cursor: "pointer", marginRight: 8,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!question.trim()}
                style={{
                  background: question.trim() ? "#7b2cbf" : "#cbd5e1", color: "#fff",
                  border: "none", borderRadius: 6, padding: "0.4rem 1rem",
                  fontSize: "0.8rem", fontWeight: 600,
                  cursor: question.trim() ? "pointer" : "not-allowed",
                }}
              >
                Submit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Q&A list */}
      {items.length === 0 ? (
        <div style={{ color: "#94a3b8", fontSize: "0.9rem", padding: "2rem 0", textAlign: "center" }}>
          No questions yet. Be the first to ask!
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {items.map((item) => (
            <div
              key={item.id}
              style={{
                padding: "1rem", background: "#fff", borderRadius: 8,
                border: "1px solid #e5e7eb",
              }}
            >
              <div style={{ marginBottom: "0.5rem" }}>
                <span style={{ fontSize: "0.7rem", color: "#7b2cbf", fontWeight: 700, marginRight: 6 }}>Q:</span>
                <span style={{ fontSize: "0.9rem", fontWeight: 600, color: "#1e293b" }}>
                  {item.question}
                </span>
              </div>
              <div style={{ fontSize: "0.7rem", color: "#94a3b8", marginBottom: "0.5rem" }}>
                Asked by {item.askedBy} · {new Date(item.askedAt).toLocaleDateString()}
              </div>
              {item.answer ? (
                <div style={{
                  padding: "0.75rem", background: "#f8fafc", borderRadius: 6,
                  borderLeft: "3px solid #7b2cbf",
                }}>
                  <div style={{ marginBottom: "0.25rem" }}>
                    <span style={{ fontSize: "0.7rem", color: "#16a34a", fontWeight: 700, marginRight: 6 }}>A:</span>
                    <span style={{ fontSize: "0.85rem", color: "#334155", lineHeight: 1.5 }}>
                      {item.answer}
                    </span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.5rem" }}>
                    <span style={{ fontSize: "0.7rem", color: "#94a3b8" }}>
                      Answered by seller · {item.answeredAt && new Date(item.answeredAt).toLocaleDateString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => onMarkHelpful(item.id)}
                      style={{
                        background: "transparent", border: "1px solid #d1d5db",
                        borderRadius: 6, padding: "0.2rem 0.6rem",
                        fontSize: "0.7rem", cursor: "pointer", color: "#64748b",
                      }}
                    >
                      👍 Helpful ({item.helpful})
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: "0.75rem", color: "#94a3b8", fontStyle: "italic" }}>
                  Waiting for seller to respond…
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
