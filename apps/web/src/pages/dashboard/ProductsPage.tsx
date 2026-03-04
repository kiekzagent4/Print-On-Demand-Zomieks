import { useCallback, useState, lazy, Suspense } from "react";
import { MockupPreview } from "@zomieks/design-tool";
import type { DesignState } from "@zomieks/design-tool";
import { useDashboard } from "../../context/DashboardContext";

/* P2: Lazy-load the DesignTool only when the modal opens */
const LazyDesignTool = lazy(() =>
  import("@zomieks/design-tool").then(m => ({ default: m.DesignTool }))
);

export function ProductsPage() {
  const vm = useDashboard();

  /* ---- Design tool modal state ----------------------------------- */
  const [designToolOpen, setDesignToolOpen] = useState(false);
  const [designMarkup, setDesignMarkup] = useState(60);

  const [saving, setSaving] = useState(false);

  const handleDesignExport = useCallback(
    async (blob: Blob, state: DesignState) => {
      setSaving(true);
      try {
        const tshirtColor = state.tshirtColor;

        // Extract text from design objects for search/description purposes
        let designText = "";
        try {
          // New format: state.objects is an array of design objects
          const objects: Array<{ type?: string; text?: string }> = state.objects ?? [];
          designText = objects
            .filter((o) => o.type === "text" && o.text)
            .map((o) => o.text)
            .join(" | ");
        } catch {
          // parse failed — leave designText empty
        }

        // 1. Create the product record and get its ID
        const productId = await vm.addProduct();
        if (!productId) return; // limit reached or error

        // 2. Upload design image to R2 for a permanent URL
        const designImageUrl = await vm.uploadDesignAsset(blob);

        // 3. Save with the real product ID + permanent image URL
        await vm.saveProduct({
          id: productId,
          name: "Custom T-Shirt",
          basePrice: 180,
          markup: designMarkup,
          designText,
          designImageUrl,
          tshirtColor,
          status: "draft",
        });

        setDesignToolOpen(false);
      } finally {
        setSaving(false);
      }
    },
    [vm, designMarkup],
  );

  return (
    <>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h1 className="page-header__title">Products</h1>
          <p className="page-header__subtitle">
            Manage your product designs. Plan: {vm.planCode} · {vm.products.length}/{vm.listingLimit} listings used
          </p>
        </div>
        <button type="button" className="btn btn-lg" onClick={() => setDesignToolOpen(true)}>
          + New Design
        </button>
      </div>

      {vm.errorMessage && (
        <div style={{ background: "var(--color-danger-light)", color: "var(--color-danger)", padding: "0.75rem 1rem", borderRadius: "var(--radius-md)", marginBottom: "var(--space-4)" }}>
          {vm.errorMessage}
        </div>
      )}

      {/* Design Tool modal */}
      {designToolOpen && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 100,
          display: "flex", alignItems: "center", justifyContent: "center", padding: "var(--space-4)",
          backdropFilter: "blur(4px)"
        }}>
          <div className="ana-card" style={{ maxWidth: 1100, width: "100%", maxHeight: "95vh", overflow: "auto", position: "relative" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: "1.25rem" }}>Design Your Product</h2>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setDesignToolOpen(false)}>
                ✕ Close
              </button>
            </div>
            <Suspense fallback={<div style={{ display: "flex", justifyContent: "center", padding: "3rem" }}><div className="spinner" /></div>}>
              <LazyDesignTool
                basePrice={180}
                platformFeePercent={15}
                onDesignExport={handleDesignExport}
                onMarkupChange={setDesignMarkup}
              />
            </Suspense>
            {saving && (
              <div style={{ position: "absolute", inset: 0, background: "rgba(255,255,255,0.7)", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "inherit" }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem" }}>
                  <div className="spinner" />
                  <span style={{ fontWeight: 600 }}>Saving product…</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Product Grid */}
      {vm.loadingProducts ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
          <div className="spinner" />
        </div>
      ) : vm.products.length === 0 ? (
        <div className="ana-card" style={{ textAlign: "center", padding: "4rem 2rem", margin: "2rem 0" }}>
          <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>👕</div>
          <h3 style={{ fontSize: "1.25rem", marginBottom: "0.5rem" }}>No products yet</h3>
          <p style={{ color: "var(--color-text-muted)", marginBottom: "1.5rem", maxWidth: "400px", marginInline: "auto" }}>
            Create your first custom design to start selling. It only takes a few minutes to set up!
          </p>
          <button type="button" className="btn btn-lg" onClick={() => setDesignToolOpen(true)} style={{ marginTop: "1.5rem" }}>
            Create Your First Design
          </button>
        </div>
      ) : (
        <div className="product-grid" style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
          gap: "1.5rem"
        }}>
          {vm.products.map((product) => {
            const salePrice = product.basePrice + product.markup;
            const sellerShare = salePrice * 0.85;
            const insight = vm.productInsights[product.id];

            return (
              <article key={product.id} className="ana-card" style={{ padding: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
                <div style={{ position: "relative", backgroundColor: "var(--color-surface-hover)", display: "flex", alignItems: "center", justifyContent: "center", padding: "1.5rem" }}>
                  <MockupPreview
                    designImageUrl={product.designImageUrl}
                    tshirtColor={product.tshirtColor || "#FFFFFF"}
                    width={220}
                  />
                  <div style={{ position: "absolute", top: "1rem", right: "1rem" }}>
                    <span className={`badge badge--${product.status || "draft"}`}>
                      {product.status || "draft"}
                    </span>
                  </div>
                </div>
                <div style={{ padding: "1.5rem", display: "flex", flexDirection: "column", flex: 1 }}>
                  <div style={{ fontSize: "1.1rem", fontWeight: 600, marginBottom: "0.5rem" }}>{product.name}</div>
                  <div style={{ fontSize: "1.25rem", color: "var(--color-primary)", fontWeight: 700, marginBottom: "1rem" }}>R{salePrice.toFixed(2)}</div>
                  
                  <div style={{ fontSize: "0.85rem", color: "var(--color-text-muted)", marginBottom: "0.25rem" }}>
                    Base: R{product.basePrice.toFixed(2)} | Markup: R{product.markup.toFixed(2)}
                  </div>
                  <div style={{ fontSize: "0.85rem", color: "var(--color-success)", fontWeight: 600, marginBottom: "1rem" }}>
                    Your Earnings: ~R{sellerShare.toFixed(2)}
                  </div>
                  
                  {insight && insight.order_count > 0 && (
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", background: "var(--glass-bg)", padding: "0.25rem 0.5rem", borderRadius: "1rem", fontSize: "0.8rem", width: "fit-content", marginBottom: "1rem", border: "1px solid var(--color-border)" }}>
                      <span style={{ color: "var(--color-warning)" }}>★</span> 
                      {insight.order_count} orders (R{insight.gross_sales.toFixed(2)})
                    </div>
                  )}

                  <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: "0.75rem", paddingTop: "1rem", borderTop: "1px solid var(--color-border)" }}>
                    <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "0.85rem", fontWeight: 500 }}>
                      Adjust Markup
                      <div style={{ display: "flex", alignItems: "center" }}>
                        <span style={{ padding: "0.3rem 0.5rem", background: "var(--color-surface-hover)", borderTopLeftRadius: "var(--radius-sm)", borderBottomLeftRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", borderRight: "none" }}>R</span>
                        <input
                          type="number"
                          min={0}
                          step={5}
                          value={product.markup}
                          onChange={(e) => vm.updateProductMarkup(product.id, Number(e.target.value))}
                          style={{ width: "80px", padding: "0.4rem", border: "1px solid var(--color-border)", borderTopRightRadius: "var(--radius-sm)", borderBottomRightRadius: "var(--radius-sm)" }}
                        />
                      </div>
                    </label>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <button type="button" className="btn" style={{ flex: 1 }} onClick={() => vm.saveProduct(product)}>
                        Save
                      </button>
                      {product.status === "published" ? (
                        <button type="button" className="btn-outline" onClick={() => vm.publishProduct(product, false)}>
                          Unpublish
                        </button>
                      ) : (
                        <button type="button" className="btn" style={{ flex: 1, background: "var(--color-success)", color: "#fff" }} onClick={() => vm.publishProduct(product, true)}>
                          Publish to Store
                        </button>
                      )}
                      <button type="button" className="btn-outline btn-danger" onClick={() => vm.removeProduct(product.id)}>
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Potential profit summary */}
      {vm.products.length > 0 && (
        <div className="ana-card" style={{ marginTop: "var(--space-6)", display: "flex", justifyContent: "space-between", alignItems: "center", background: "linear-gradient(45deg, var(--color-surface), var(--color-surface-hover))" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
            <div style={{ fontSize: "2rem" }}>💰</div>
            <div>
              <div style={{ fontWeight: 600 }}>Total Potential Profit</div>
              <div style={{ fontSize: "0.85rem", color: "var(--color-text-muted)" }}>If every product sells exactly 1 unit</div>
            </div>
          </div>
          <div style={{ fontWeight: 800, fontSize: "1.75rem", color: "var(--color-success)" }}>
            R{vm.totalPotentialProfit.toFixed(2)}
          </div>
        </div>
      )}
    </>
  );
}
