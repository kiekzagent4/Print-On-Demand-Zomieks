import { useDashboard } from "../../context/DashboardContext";

export function AdminProductsPage() {
  const vm = useDashboard();

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Product Pricing</h1>
        <p className="page-header__subtitle">
          Set and update base pricing for products on the platform.
        </p>
      </div>

      <div className="card">
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
          <span style={{ fontSize: "1.2rem" }}>🏷️</span>
          <h3 style={{ margin: 0 }}>Update Product Base Price</h3>
        </div>
        <p style={{ color: "var(--color-text-secondary)", fontSize: "0.88rem", marginBottom: "var(--space-4)" }}>
          Enter a product ID and set its new base price. Sellers keep their markup on top.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: "var(--space-3)", alignItems: "end" }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" htmlFor="admin-product-id">Product ID</label>
            <input
              id="admin-product-id"
              type="text"
              className="form-input"
              value={vm.adminProductId}
              onChange={(e) => vm.setAdminProductId(e.target.value)}
              placeholder="e.g., tee"
            />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" htmlFor="admin-base-price">New Base Price (R)</label>
            <input
              id="admin-base-price"
              type="number"
              className="form-input"
              min={0}
              value={vm.adminBasePrice}
              onChange={(e) => vm.setAdminBasePrice(Number(e.target.value))}
            />
          </div>
          <button type="button" className="btn" onClick={vm.adminUpdateProductPricing} style={{ whiteSpace: "nowrap" }}>
            Update Pricing
          </button>
        </div>
      </div>

      {/* Current Products */}
      <div className="card" style={{ marginTop: "var(--space-6)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "var(--space-4)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
            <span style={{ fontSize: "1.2rem" }}>📦</span>
            <h3 style={{ margin: 0 }}>All Platform Products</h3>
          </div>
          <span style={{
            padding: "3px 12px", borderRadius: "var(--radius-full)", fontSize: "0.78rem",
            fontWeight: 600, background: "var(--color-primary-light)", color: "var(--color-primary)",
          }}>
            {vm.products.length} product{vm.products.length !== 1 ? "s" : ""}
          </span>
        </div>
        {vm.products.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state__icon">📦</div>
            <h3 className="empty-state__title">No products found</h3>
            <p className="empty-state__text">Products will appear here once sellers create them.</p>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="order-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Base Price</th>
                  <th>Markup</th>
                  <th>Sale Price</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {vm.products.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontFamily: "var(--font-mono)", fontSize: "0.8rem" }}>{p.id}</td>
                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                    <td>R{p.basePrice.toFixed(2)}</td>
                    <td>R{p.markup.toFixed(2)}</td>
                    <td style={{ fontWeight: 700, color: "var(--color-primary)" }}>R{(p.basePrice + p.markup).toFixed(2)}</td>
                    <td>
                      <span className={`badge badge--${p.status || "draft"}`}>{p.status || "draft"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
