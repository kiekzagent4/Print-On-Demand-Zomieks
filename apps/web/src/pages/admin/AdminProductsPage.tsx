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
        <h3>Update Product Base Price</h3>
        <p style={{ color: "var(--color-text-secondary)", fontSize: "0.9rem", marginBottom: "var(--space-4)" }}>
          Enter a product ID and set its new base price. Sellers keep their markup on top.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: "var(--space-3)", alignItems: "end" }}>
          <div>
            <label htmlFor="admin-product-id">Product ID</label>
            <input
              id="admin-product-id"
              type="text"
              value={vm.adminProductId}
              onChange={(e) => vm.setAdminProductId(e.target.value)}
              placeholder="e.g., tee"
            />
          </div>
          <div>
            <label htmlFor="admin-base-price">New Base Price (R)</label>
            <input
              id="admin-base-price"
              type="number"
              min={0}
              value={vm.adminBasePrice}
              onChange={(e) => vm.setAdminBasePrice(Number(e.target.value))}
            />
          </div>
          <button type="button" onClick={vm.adminUpdateProductPricing}>
            Update Pricing
          </button>
        </div>
      </div>

      {/* Current Products */}
      <div className="card" style={{ marginTop: "var(--space-6)" }}>
        <h3>All Platform Products</h3>
        {vm.products.length === 0 ? (
          <p style={{ color: "var(--color-text-muted)" }}>No products found.</p>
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
                    <td style={{ fontWeight: 600 }}>R{(p.basePrice + p.markup).toFixed(2)}</td>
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
