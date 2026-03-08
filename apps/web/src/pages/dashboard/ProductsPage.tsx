import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { MockupPreview } from "@zomieks/design-tool";
import { useDashboard } from "../../context/DashboardContext";

const cardVariants = {
  hidden: { opacity: 0, y: 20, scale: 0.97 },
  visible: (i: number) => ({
    opacity: 1, y: 0, scale: 1,
    transition: { delay: i * 0.06, duration: 0.4, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

export function ProductsPage() {
  const vm = useDashboard();
  const navigate = useNavigate();

  return (
    <>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h1 className="page-header__title">Products</h1>
          <p className="page-header__subtitle">
            Manage your product designs. Plan: {vm.planCode} · {vm.products.length}/{vm.listingLimit} listings used
          </p>
        </div>
        <motion.button
          type="button"
          className="btn btn-lg btn-shimmer"
          onClick={() => navigate("/dashboard/products/design")}
          whileHover={{ scale: 1.02, y: -2 }}
          whileTap={{ scale: 0.98 }}
        >
          + New Design
        </motion.button>
      </div>

      {vm.errorMessage && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          style={{ background: "var(--color-danger-light)", color: "var(--color-danger)", padding: "0.75rem 1rem", borderRadius: "var(--radius-md)", marginBottom: "var(--space-4)", border: "1px solid rgba(239, 68, 68, 0.15)" }}
        >
          {vm.errorMessage}
        </motion.div>
      )}

      {/* Product Grid */}
      {vm.loadingProducts ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "1.5rem" }}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="card-interactive" style={{ padding: 0, overflow: "hidden" }}>
              <div style={{ height: 240, background: "linear-gradient(90deg, var(--color-border-light) 25%, var(--color-surface-hover) 50%, var(--color-border-light) 75%)", backgroundSize: "200% 100%", animation: "ana-shimmer 1.5s infinite" }} />
              <div style={{ padding: "1.5rem" }}>
                <div style={{ height: 20, width: "60%", borderRadius: 8, background: "var(--color-border-light)", marginBottom: 12 }} />
                <div style={{ height: 16, width: "40%", borderRadius: 8, background: "var(--color-border-light)" }} />
              </div>
            </div>
          ))}
        </div>
      ) : vm.products.length === 0 ? (
        <motion.div
          className="empty-state-enhanced"
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="empty-state-enhanced__icon">👕</div>
          <h3 className="empty-state-enhanced__title">No products yet</h3>
          <p className="empty-state-enhanced__desc">
            Create your first custom design to start selling. It only takes a few minutes to set up!
          </p>
          <motion.button
            type="button"
            className="btn btn-lg btn-shimmer"
            onClick={() => navigate("/dashboard/products/design")}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
          >
            Create Your First Design
          </motion.button>
        </motion.div>
      ) : (
        <div className="product-grid" style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
          gap: "1.5rem"
        }}>
          {vm.products.map((product, idx) => {
            const salePrice = product.basePrice + product.markup;
            const insight = vm.productInsights[product.id];

            return (
              <motion.article
                key={product.id}
                className="product-card-enhanced"
                custom={idx}
                initial="hidden"
                animate="visible"
                variants={cardVariants}
              >
                <div className="product-card-enhanced__image-wrap" style={{ padding: "1.5rem", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {product.mockupImageUrlFront ? (
                    <img
                      src={product.mockupImageUrlFront}
                      alt={product.name}
                      style={{ maxWidth: 220, width: "100%", height: "auto", objectFit: "contain" }}
                      loading="lazy"
                    />
                  ) : (
                    <MockupPreview
                      designImageUrl={product.designImageUrl}
                      tshirtColor={product.tshirtColor || "#FFFFFF"}
                      width={220}
                    />
                  )}
                  <div className="product-card-enhanced__status">
                    <span className={`badge badge--${product.status || "draft"}`}>
                      {product.status || "draft"}
                    </span>
                  </div>
                  <div className="product-card-enhanced__overlay">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => navigate(`/dashboard/products/design?edit=${product.id}`)}
                      style={{ background: "rgba(255,255,255,0.9)", color: "var(--color-primary)", border: "none" }}
                    >
                      Edit Design
                    </button>
                  </div>
                </div>
                <div className="product-card-enhanced__body">
                  <div className="product-card-enhanced__name">{product.name}</div>
                  <div className="product-card-enhanced__price">R{salePrice.toFixed(2)}</div>

                  <div style={{ fontSize: "0.82rem", color: "var(--color-text-muted)", marginTop: "var(--space-2)" }}>
                    Base: R{product.basePrice.toFixed(2)} · Markup: R{product.markup.toFixed(2)}
                  </div>
                  <div style={{ fontSize: "0.85rem", color: "var(--color-success)", fontWeight: 700, marginTop: 2 }}>
                    Profit: R{product.markup.toFixed(2)}
                  </div>

                  {insight && insight.order_count > 0 && (
                    <div style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.4rem",
                      background: "linear-gradient(135deg, rgba(245, 158, 11, 0.08), rgba(249, 115, 22, 0.06))",
                      padding: "4px 10px",
                      borderRadius: "var(--radius-full)",
                      fontSize: "0.78rem",
                      fontWeight: 600,
                      width: "fit-content",
                      marginTop: "var(--space-2)",
                      border: "1px solid rgba(245, 158, 11, 0.15)",
                      color: "#b45309",
                    }}>
                      <span>★</span>
                      {insight.order_count} orders (R{insight.gross_sales.toFixed(2)})
                    </div>
                  )}

                  <div style={{ marginTop: "var(--space-4)", display: "flex", flexDirection: "column", gap: "var(--space-3)", paddingTop: "var(--space-3)", borderTop: "1px solid var(--color-border-light)" }}>
                    <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "0.82rem", fontWeight: 600 }}>
                      Adjust Markup
                      <div style={{ display: "flex", alignItems: "center" }}>
                        <span style={{ padding: "0.3rem 0.5rem", background: "var(--color-surface-hover)", borderTopLeftRadius: "var(--radius-sm)", borderBottomLeftRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", borderRight: "none", fontSize: "0.8rem" }}>R</span>
                        <input
                          type="number"
                          min={0}
                          step={5}
                          value={product.markup}
                          onChange={(e) => vm.updateProductMarkup(product.id, Number(e.target.value))}
                          style={{ width: "75px", padding: "0.35rem", border: "1px solid var(--color-border)", borderTopRightRadius: "var(--radius-sm)", borderBottomRightRadius: "var(--radius-sm)", fontSize: "0.85rem" }}
                        />
                      </div>
                    </label>
                    <div style={{ display: "flex", gap: "var(--space-2)" }}>
                      <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={() => vm.saveProduct(product)}>
                        Save
                      </button>
                      <button type="button" className="btn-outline btn-sm" onClick={() => navigate(`/dashboard/products/design?edit=${product.id}`)}>
                        Edit
                      </button>
                    </div>
                    <div style={{ display: "flex", gap: "var(--space-2)" }}>
                      {product.status === "published" ? (
                        <button type="button" className="btn-outline btn-sm" onClick={() => vm.publishProduct(product, false)}>
                          Unpublish
                        </button>
                      ) : (
                        <button type="button" className="btn-success btn-sm" style={{ flex: 1 }} onClick={() => vm.publishProduct(product, true)}>
                          Publish to Store
                        </button>
                      )}
                      <button type="button" className="btn-outline btn-sm btn--danger" onClick={() => vm.removeProduct(product.id)}>
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Potential profit summary */}
      {vm.products.length > 0 && (
        <motion.div
          className="card-interactive"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.5 }}
          style={{
            marginTop: "var(--space-6)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            background: "linear-gradient(135deg, rgba(16, 185, 129, 0.04), rgba(20, 184, 166, 0.04))",
            border: "1px solid rgba(16, 185, 129, 0.12)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
            <div style={{
              fontSize: "1.5rem",
              width: 48,
              height: 48,
              borderRadius: "var(--radius-lg)",
              background: "linear-gradient(135deg, rgba(16, 185, 129, 0.1), rgba(20, 184, 166, 0.06))",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}>💰</div>
            <div>
              <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>Total Potential Profit</div>
              <div style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>If every product sells exactly 1 unit</div>
            </div>
          </div>
          <div style={{ fontWeight: 800, fontSize: "1.75rem", color: "var(--color-success)" }}>
            R{vm.totalPotentialProfit.toFixed(2)}
          </div>
        </motion.div>
      )}
    </>
  );
}
