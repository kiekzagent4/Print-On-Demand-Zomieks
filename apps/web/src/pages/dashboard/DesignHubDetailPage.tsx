import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { API_BASE } from "../../lib/api";
import { MockupPreview } from "@zomieks/design-tool";

type DesignDetail = {
  id: string;
  name: string;
  description: string;
  category: string;
  previewImageUrl: string | null;
  previewImageUrlBack: string | null;
  price: number;
  salesCount: number;
  sellerName: string;
  sellerStoreSlug: string | null;
  createdAt: string;
  isOwnDesign: boolean;
  alreadyOwned: boolean;
};

const TSHIRT_COLORS = ["#FFFFFF", "#000000", "#1e293b", "#dc2626", "#2563eb", "#16a34a"];

export function DesignHubDetailPage() {
  const { designId } = useParams<{ designId: string }>();
  const navigate = useNavigate();
  const token = localStorage.getItem("zomieks_token");
  const [design, setDesign] = useState<DesignDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [error, setError] = useState("");
  const [showBack, setShowBack] = useState(false);
  const [selectedColor, setSelectedColor] = useState("#FFFFFF");

  useEffect(() => {
    if (!designId) return;
    setLoading(true);
    fetch(`${API_BASE}/marketplace/designs/${designId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Design not found");
        const data = (await res.json()) as { design: DesignDetail };
        setDesign(data.design);
      })
      .catch(() => setError("Design not found or no longer available."))
      .finally(() => setLoading(false));
  }, [designId, token]);

  const handlePurchase = async () => {
    if (!design) return;
    setPurchasing(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/marketplace/designs/${design.id}/purchase`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as {
        error?: string;
        product?: { id: string; name: string };
        checkout?: {
          provider: string;
          method: string;
          redirectUrl?: string;
          action?: string;
          fields?: Record<string, string>;
          amount: number;
        };
      };

      if (!res.ok) throw new Error(data.error || "Purchase failed");

      // Free design — instant import
      if (data.product) {
        navigate("/dashboard/products", { state: { message: `Design "${data.product.name}" added to your products!` } });
        return;
      }

      // Paid design — Ozow redirect
      if (data.checkout) {
        if (data.checkout.method === "redirect" && data.checkout.redirectUrl) {
          window.location.href = data.checkout.redirectUrl;
          return;
        }
        // Form POST fallback
        if (data.checkout.method === "form_post" && data.checkout.action && data.checkout.fields) {
          const form = document.createElement("form");
          form.method = "POST";
          form.action = data.checkout.action;
          for (const [key, value] of Object.entries(data.checkout.fields)) {
            const input = document.createElement("input");
            input.type = "hidden";
            input.name = key;
            input.value = value;
            form.appendChild(input);
          }
          document.body.appendChild(form);
          form.submit();
          return;
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to purchase design.");
    } finally {
      setPurchasing(false);
    }
  };

  const priceDisplay = design ? (design.price === 0 ? "Free" : `R${(design.price / 100).toFixed(2)}`) : "";

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: 80 }}>
        <div className="spinner" />
      </div>
    );
  }

  if (error && !design) {
    return (
      <div style={{
        textAlign: "center", padding: "80px 24px",
        background: "#fff", borderRadius: 20, border: "1px solid #e2e8f0",
      }}>
        <div style={{ fontSize: "4rem", marginBottom: 16 }}>😕</div>
        <h3 style={{ fontSize: "1.3rem", fontWeight: 700, margin: "0 0 8px" }}>{error}</h3>
        <Link to="/dashboard/design-hub" className="btn" style={{
          display: "inline-block", marginTop: 20, padding: "12px 28px",
          borderRadius: 10, fontSize: "0.9rem",
        }}>
          Back to Design Hub
        </Link>
      </div>
    );
  }

  if (!design) return null;

  const currentImageUrl = showBack && design.previewImageUrlBack
    ? design.previewImageUrlBack
    : design.previewImageUrl;

  return (
    <>
      {/* Breadcrumb */}
      <div style={{
        marginBottom: 24, fontSize: "0.85rem", color: "#94a3b8",
        display: "flex", alignItems: "center", gap: 6,
      }}>
        <Link to="/dashboard" style={{ color: "#7c3aed", textDecoration: "none", fontWeight: 500 }}>Dashboard</Link>
        <span>/</span>
        <Link to="/dashboard/design-hub" style={{ color: "#7c3aed", textDecoration: "none", fontWeight: 500 }}>Design Hub</Link>
        <span>/</span>
        <span style={{ color: "#64748b" }}>{design.name}</span>
      </div>

      <div style={{
        display: "grid",
        gridTemplateColumns: "1.2fr 1fr",
        gap: 32,
        alignItems: "start",
      }}>
        {/* ========== LEFT: T-Shirt Mockup ========== */}
        <div style={{
          background: "#fff", borderRadius: 20, overflow: "hidden",
          border: "1px solid #e2e8f0", boxShadow: "0 2px 12px rgba(0,0,0,0.04)",
        }}>
          {/* Mockup display */}
          <div style={{
            background: "linear-gradient(145deg, #f8f9ff 0%, #eef1ff 50%, #e8eeff 100%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "40px 24px",
            minHeight: 420,
          }}>
            {currentImageUrl ? (
              <MockupPreview
                designImageUrl={currentImageUrl}
                tshirtColor={selectedColor}
                width={360}
                sideView={showBack ? "back" : "front"}
              />
            ) : (
              <div style={{ textAlign: "center", color: "#94a3b8" }}>
                <div style={{ fontSize: "6rem", opacity: 0.2, marginBottom: 8 }}>👕</div>
                <p style={{ fontSize: "1rem" }}>Preview not available</p>
              </div>
            )}
          </div>

          {/* Controls bar */}
          <div style={{
            padding: "16px 20px",
            borderTop: "1px solid #e2e8f0",
            display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            {/* Front/Back toggle */}
            <div style={{ display: "flex", gap: 6 }}>
              {(["front", "back"] as const).map((side) => {
                const isActive = side === "front" ? !showBack : showBack;
                const hasImage = side === "front" ? !!design.previewImageUrl : !!design.previewImageUrlBack;
                return (
                  <button
                    key={side}
                    onClick={() => setShowBack(side === "back")}
                    disabled={!hasImage}
                    style={{
                      padding: "8px 20px", borderRadius: 10, border: "none",
                      background: isActive ? "linear-gradient(135deg, #7c3aed, #a855f7)" : "#f1f5f9",
                      color: isActive ? "#fff" : hasImage ? "#64748b" : "#cbd5e1",
                      fontWeight: 700, fontSize: "0.82rem", cursor: hasImage ? "pointer" : "default",
                      transition: "all 0.15s", textTransform: "capitalize",
                    }}
                  >
                    {side}
                  </button>
                );
              })}
            </div>

            {/* Color swatches */}
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <span style={{ fontSize: "0.72rem", color: "#94a3b8", marginRight: 4 }}>Preview on:</span>
              {TSHIRT_COLORS.map((color) => (
                <button
                  key={color}
                  onClick={() => setSelectedColor(color)}
                  title={color}
                  style={{
                    width: 26, height: 26, borderRadius: "50%",
                    background: color, border: selectedColor === color
                      ? "3px solid #7c3aed" : `2px solid ${color === "#FFFFFF" ? "#e2e8f0" : "transparent"}`,
                    cursor: "pointer", transition: "transform 0.15s",
                    transform: selectedColor === color ? "scale(1.15)" : "scale(1)",
                    boxShadow: selectedColor === color ? "0 0 0 2px rgba(124,58,237,0.3)" : "none",
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* ========== RIGHT: Product Info ========== */}
        <div>
          {/* Category badge */}
          <span style={{
            display: "inline-block", padding: "5px 14px", borderRadius: 20,
            background: "#f0e6ff", color: "#7c3aed",
            fontSize: "0.78rem", fontWeight: 700, textTransform: "capitalize",
            marginBottom: 12,
          }}>
            {design.category}
          </span>

          <h1 style={{ fontSize: "2rem", fontWeight: 800, margin: "0 0 8px", color: "#0f172a", lineHeight: 1.2 }}>
            {design.name}
          </h1>

          <p style={{ fontSize: "0.92rem", color: "#64748b", marginBottom: 20 }}>
            by <strong style={{ color: "#334155" }}>{design.sellerName}</strong>
          </p>

          {/* Price */}
          <div style={{
            fontSize: "2.4rem", fontWeight: 900,
            background: "linear-gradient(135deg, #7c3aed, #a855f7)",
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
            marginBottom: 20,
          }}>
            {priceDisplay}
          </div>

          {/* Stats */}
          <div style={{
            display: "flex", gap: 24, padding: "16px 20px",
            background: "#f8fafc", borderRadius: 14, border: "1px solid #e2e8f0",
            marginBottom: 20,
          }}>
            <div>
              <div style={{ fontSize: "0.72rem", color: "#94a3b8", fontWeight: 500, marginBottom: 3 }}>Sales</div>
              <div style={{ fontSize: "1.2rem", fontWeight: 800, color: "#0f172a" }}>{design.salesCount}</div>
            </div>
            <div style={{ width: 1, background: "#e2e8f0" }} />
            <div>
              <div style={{ fontSize: "0.72rem", color: "#94a3b8", fontWeight: 500, marginBottom: 3 }}>Listed</div>
              <div style={{ fontSize: "1.2rem", fontWeight: 800, color: "#0f172a" }}>
                {new Date(design.createdAt).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" })}
              </div>
            </div>
          </div>

          {/* Description */}
          {design.description && (
            <div style={{ marginBottom: 24 }}>
              <h3 style={{ fontSize: "0.92rem", fontWeight: 700, marginBottom: 8, color: "#334155" }}>About this design</h3>
              <p style={{ fontSize: "0.9rem", lineHeight: 1.7, color: "#64748b", margin: 0 }}>
                {design.description}
              </p>
            </div>
          )}

          {/* Error */}
          {error && (
            <div style={{
              padding: "14px 18px", marginBottom: 16, borderRadius: 12,
              background: "#fef2f2", color: "#991b1b", fontSize: "0.88rem", fontWeight: 500,
              border: "1px solid #fca5a5",
            }}>
              {error}
            </div>
          )}

          {/* CTA Section */}
          {design.alreadyOwned ? (
            <div style={{
              padding: "20px 24px", borderRadius: 16,
              background: "linear-gradient(135deg, #ecfdf5, #d1fae5)",
              border: "1px solid #a7f3d0",
              textAlign: "center",
            }}>
              <div style={{ fontSize: "1.5rem", marginBottom: 8 }}>✅</div>
              <div style={{ fontWeight: 700, fontSize: "1.05rem", color: "#065f46", marginBottom: 6 }}>
                You already own this design
              </div>
              <p style={{ fontSize: "0.85rem", color: "#047857", margin: "0 0 12px" }}>
                Check your Products tab to edit pricing and publish it.
              </p>
              <button
                onClick={() => navigate("/dashboard/products")}
                style={{
                  padding: "10px 24px", borderRadius: 10, border: "2px solid #16a34a",
                  background: "#fff", color: "#16a34a", fontWeight: 700,
                  fontSize: "0.88rem", cursor: "pointer",
                }}
              >
                Go to Products
              </button>
            </div>
          ) : design.isOwnDesign ? (
            <div style={{
              padding: "20px 24px", borderRadius: 16,
              background: "#f0e6ff", border: "1px solid #d8b4fe",
              textAlign: "center",
            }}>
              <div style={{ fontSize: "1.5rem", marginBottom: 8 }}>🎨</div>
              <div style={{ fontWeight: 700, fontSize: "1.05rem", color: "#6d28d9" }}>
                This is your own design
              </div>
              <p style={{ fontSize: "0.85rem", color: "#7c3aed", margin: "8px 0 0" }}>
                You created this masterpiece! Other sellers can buy and sell it.
              </p>
            </div>
          ) : (
            <button
              disabled={purchasing}
              onClick={handlePurchase}
              style={{
                width: "100%", padding: "18px 24px", fontSize: "1.15rem", fontWeight: 800,
                background: purchasing ? "#cbd5e1" : "linear-gradient(135deg, #7c3aed, #a855f7)",
                color: "#fff", border: "none", borderRadius: 14,
                cursor: purchasing ? "wait" : "pointer",
                boxShadow: purchasing ? "none" : "0 6px 24px rgba(124,58,237,0.3)",
                transition: "all 0.2s",
                letterSpacing: 0.3,
              }}
            >
              {purchasing ? "Processing..." : design.price === 0 ? "Get This Design — Free!" : `Buy for ${priceDisplay}`}
            </button>
          )}

          {design.price > 0 && !design.alreadyOwned && !design.isOwnDesign && (
            <p style={{ fontSize: "0.78rem", color: "#94a3b8", textAlign: "center", marginTop: 10 }}>
              Secure payment via Ozow (SA instant EFT)
            </p>
          )}

          {/* What you get */}
          <div style={{
            marginTop: 24, padding: "22px 24px", borderRadius: 16,
            background: "#fff", border: "1px solid #e2e8f0",
          }}>
            <h3 style={{ fontSize: "1rem", fontWeight: 700, marginBottom: 14, color: "#0f172a" }}>
              What you get
            </h3>
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {[
                ["📦", "Full design files (front & back)"],
                ["📋", "Added to your Products tab as a draft"],
                ["💰", "Set your own markup & pricing"],
                ["🚀", "Sell on your store immediately"],
                ["✅", "Commercial license included"],
              ].map(([icon, text]) => (
                <li key={text} style={{
                  padding: "8px 0", display: "flex", alignItems: "center", gap: 12,
                  fontSize: "0.9rem", color: "#334155",
                  borderBottom: "1px solid #f1f5f9",
                }}>
                  <span style={{ fontSize: "1.1rem" }}>{icon}</span>
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* How it works mini */}
          <div style={{
            marginTop: 16, padding: "18px 24px", borderRadius: 14,
            background: "linear-gradient(135deg, #faf5ff, #f0e6ff)",
            border: "1px solid #e9d5ff",
          }}>
            <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#6d28d9", marginBottom: 8 }}>
              How it works
            </div>
            <div style={{ fontSize: "0.82rem", color: "#7c3aed", lineHeight: 1.7 }}>
              Buy this design and it instantly appears in your <strong>Products</strong> tab as a draft.
              Set your own selling price, publish it, and every time a customer orders,
              we print and ship it for you. You keep the profit!
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
