import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { API_BASE } from "../../lib/api";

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

export function DesignHubDetailPage() {
  const { designId } = useParams<{ designId: string }>();
  const navigate = useNavigate();
  const token = localStorage.getItem("zomieks_token");
  const [design, setDesign] = useState<DesignDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [error, setError] = useState("");
  const [showBack, setShowBack] = useState(false);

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
      <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
        <div className="spinner" />
      </div>
    );
  }

  if (error && !design) {
    return (
      <div className="card" style={{ textAlign: "center", padding: "var(--space-12)" }}>
        <div style={{ fontSize: "3rem", marginBottom: "var(--space-4)" }}>😕</div>
        <h3>{error}</h3>
        <Link to="/dashboard/design-hub" className="btn" style={{ marginTop: "var(--space-4)" }}>
          Back to Design Hub
        </Link>
      </div>
    );
  }

  if (!design) return null;

  return (
    <>
      {/* Breadcrumb */}
      <div style={{ marginBottom: "var(--space-4)", fontSize: "0.85rem", color: "var(--color-text-muted)" }}>
        <Link to="/dashboard" style={{ color: "var(--color-primary)", textDecoration: "none" }}>Dashboard</Link>
        {" / "}
        <Link to="/dashboard/design-hub" style={{ color: "var(--color-primary)", textDecoration: "none" }}>Design Hub</Link>
        {" / "}
        <span>{design.name}</span>
      </div>

      <div style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: "var(--space-6)",
        alignItems: "start",
      }}>
        {/* Left: Preview Images */}
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <div style={{
            aspectRatio: "1",
            background: "linear-gradient(135deg, #f8f9ff 0%, #eef1ff 100%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
          }}>
            {(showBack && design.previewImageUrlBack) || design.previewImageUrl ? (
              <img
                src={(showBack && design.previewImageUrlBack ? design.previewImageUrlBack : design.previewImageUrl) || ""}
                alt={design.name}
                style={{ maxWidth: "90%", maxHeight: "90%", objectFit: "contain" }}
              />
            ) : (
              <div style={{ textAlign: "center", color: "var(--color-text-muted)" }}>
                <div style={{ fontSize: "5rem", opacity: 0.3, marginBottom: "var(--space-2)" }}>🎨</div>
                <p>Preview not available</p>
              </div>
            )}
          </div>

          {/* Front/Back toggle */}
          {design.previewImageUrlBack && (
            <div style={{
              display: "flex", gap: "var(--space-2)", padding: "var(--space-3)",
              justifyContent: "center", borderTop: "1px solid var(--color-border)",
            }}>
              <button
                className={`btn ${!showBack ? "" : "btn--secondary"}`}
                style={{ fontSize: "0.8rem", padding: "var(--space-1) var(--space-3)" }}
                onClick={() => setShowBack(false)}
              >
                Front
              </button>
              <button
                className={`btn ${showBack ? "" : "btn--secondary"}`}
                style={{ fontSize: "0.8rem", padding: "var(--space-1) var(--space-3)" }}
                onClick={() => setShowBack(true)}
              >
                Back
              </button>
            </div>
          )}
        </div>

        {/* Right: Product Info */}
        <div>
          {/* Category badge */}
          <span style={{
            display: "inline-block", padding: "4px 12px", borderRadius: "999px",
            background: "var(--color-primary-light)", color: "var(--color-primary)",
            fontSize: "0.75rem", fontWeight: 600, textTransform: "capitalize",
            marginBottom: "var(--space-3)",
          }}>
            {design.category}
          </span>

          <h1 style={{ fontSize: "1.75rem", fontWeight: 700, margin: "0 0 var(--space-2)", color: "var(--color-text)" }}>
            {design.name}
          </h1>

          <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)", marginBottom: "var(--space-4)" }}>
            by <strong>{design.sellerName}</strong>
          </p>

          {/* Price */}
          <div style={{
            fontSize: "2rem", fontWeight: 800, color: "var(--color-primary)",
            marginBottom: "var(--space-4)",
          }}>
            {priceDisplay}
          </div>

          {/* Stats */}
          <div className="card" style={{ marginBottom: "var(--space-4)", padding: "var(--space-3)" }}>
            <div style={{ display: "flex", gap: "var(--space-6)" }}>
              <div>
                <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)", marginBottom: 2 }}>Sales</div>
                <div style={{ fontSize: "1.1rem", fontWeight: 700 }}>{design.salesCount}</div>
              </div>
              <div>
                <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)", marginBottom: 2 }}>Listed</div>
                <div style={{ fontSize: "1.1rem", fontWeight: 700 }}>
                  {new Date(design.createdAt).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" })}
                </div>
              </div>
            </div>
          </div>

          {/* Description */}
          {design.description && (
            <div style={{ marginBottom: "var(--space-4)" }}>
              <h3 style={{ fontSize: "0.9rem", fontWeight: 600, marginBottom: "var(--space-2)" }}>Description</h3>
              <p style={{ fontSize: "0.85rem", lineHeight: 1.6, color: "var(--color-text-secondary)" }}>
                {design.description}
              </p>
            </div>
          )}

          {/* Error */}
          {error && (
            <div style={{
              padding: "var(--space-3)", marginBottom: "var(--space-3)", borderRadius: "var(--radius-md)",
              background: "var(--color-danger-light)", color: "var(--color-danger)", fontSize: "0.85rem",
            }}>
              {error}
            </div>
          )}

          {/* Purchase button */}
          {design.alreadyOwned ? (
            <div className="card" style={{
              background: "var(--color-success-light)", color: "var(--color-success)",
              textAlign: "center", fontWeight: 600,
            }}>
              You already own this design — check your Products page
            </div>
          ) : design.isOwnDesign ? (
            <div className="card" style={{
              background: "var(--color-primary-light)", color: "var(--color-primary)",
              textAlign: "center", fontWeight: 600,
            }}>
              This is your own design
            </div>
          ) : (
            <button
              className="btn"
              disabled={purchasing}
              onClick={handlePurchase}
              style={{
                width: "100%", padding: "var(--space-3)", fontSize: "1rem", fontWeight: 700,
                background: "var(--color-primary)", color: "#fff", border: "none",
                borderRadius: "var(--radius-md)", cursor: purchasing ? "wait" : "pointer",
              }}
            >
              {purchasing ? "Processing..." : design.price === 0 ? "Get Free Design" : `Buy for ${priceDisplay}`}
            </button>
          )}

          {design.price > 0 && !design.alreadyOwned && !design.isOwnDesign && (
            <p style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", textAlign: "center", marginTop: "var(--space-2)" }}>
              Secure payment via Ozow (SA instant EFT)
            </p>
          )}

          {/* What you get */}
          <div className="card" style={{ marginTop: "var(--space-4)" }}>
            <h3 style={{ fontSize: "0.9rem", fontWeight: 600, marginBottom: "var(--space-3)" }}>What you get</h3>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, fontSize: "0.85rem" }}>
              {[
                "Full design files (front & back)",
                "Added to your Products as a draft",
                "Set your own markup & pricing",
                "Sell on your store immediately",
                "Commercial license included",
              ].map((item) => (
                <li key={item} style={{ padding: "var(--space-1) 0", display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                  <span style={{ color: "var(--color-success)", fontWeight: 700 }}>✓</span> {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
