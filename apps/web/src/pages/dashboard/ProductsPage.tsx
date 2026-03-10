import { useState, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { MockupPreview } from "@zomieks/design-tool";
import { useDashboard } from "../../context/DashboardContext";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../components/Toast";
import { API_BASE as API } from "../../lib/api";

function getMarkupBand(markup: number) {
  if (markup < 80) return { label: "Weak", color: "#dc2626" };
  if (markup < 120) return { label: "Balanced", color: "#d97706" };
  if (markup < 180) return { label: "Healthy", color: "#059669" };
  return { label: "Premium", color: "#2563eb" };
}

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
  const { user } = useAuth();
  const storeSlug = user?.storeSlug;
  const { addToast } = useToast();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<string | null>(null);
  const [platformFeePercent, setPlatformFeePercent] = useState(15);

  useEffect(() => {
    fetch(`${API}/pricing-settings`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (data?.platformFeePercent !== undefined) {
          setPlatformFeePercent(Number(data.platformFeePercent) || 15);
        }
      })
      .catch(() => {});
  }, []);

  const toggleSelect = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    if (selected.size === vm.products.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(vm.products.map((p) => p.id)));
    }
  }, [vm.products, selected.size]);

  const clearSelection = useCallback(() => setSelected(new Set()), []);

  const handleBulkPublish = useCallback(async (publish: boolean) => {
    const products = vm.products.filter((p) => selected.has(p.id));
    let count = 0;
    for (const product of products) {
      try {
        await vm.publishProduct(product, publish);
        count++;
      } catch { /* continue */ }
    }
    addToast(`${count} product${count !== 1 ? "s" : ""} ${publish ? "published" : "unpublished"}`, "success");
    clearSelection();
  }, [vm, selected, addToast, clearSelection]);

  const handleBulkDelete = useCallback(async () => {
    if (!bulkAction) {
      setBulkAction("delete");
      return;
    }
    const ids = [...selected];
    let count = 0;
    for (const id of ids) {
      try {
        await vm.removeProduct(id);
        count++;
      } catch { /* continue */ }
    }
    addToast(`${count} product${count !== 1 ? "s" : ""} deleted`, "success");
    clearSelection();
    setBulkAction(null);
  }, [vm, selected, addToast, clearSelection, bulkAction]);

  return (
    <>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h1 className="page-header__title">Products</h1>
          <p className="page-header__subtitle">
            Manage your product designs. Plan: {vm.planCode} · {vm.products.length}/{vm.listingLimit} listings used
          </p>
        </div>
        <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
          {vm.products.length > 1 && (
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={selectAll}
              style={{ fontSize: "0.82rem" }}
            >
              {selected.size === vm.products.length ? "Deselect All" : "Select All"}
            </button>
          )}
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
            const sellerPayout = product.markup * (1 - platformFeePercent / 100);
            const markupBand = getMarkupBand(product.markup);
            const insight = vm.productInsights[product.id];
            const isSelected = selected.has(product.id);

            return (
              <motion.article
                key={product.id}
                className="product-card-enhanced"
                custom={idx}
                initial="hidden"
                animate="visible"
                variants={cardVariants}
                style={{
                  outline: isSelected ? "2px solid var(--color-primary)" : "none",
                  outlineOffset: -2,
                  transition: "outline 0.15s ease",
                }}
              >
                <div className="product-card-enhanced__image-wrap" style={{ padding: "1.5rem", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}>
                  {/* Selection checkbox */}
                  <label
                    style={{
                      position: "absolute", top: 12, left: 12, zIndex: 3,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      width: 24, height: 24, borderRadius: 6,
                      background: isSelected ? "var(--color-primary)" : "rgba(255,255,255,0.9)",
                      border: isSelected ? "none" : "2px solid var(--color-border)",
                      cursor: "pointer", transition: "all 0.15s",
                      boxShadow: "0 2px 6px rgba(0,0,0,0.08)",
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(product.id)}
                      style={{ display: "none" }}
                    />
                    {isSelected && (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                    )}
                  </label>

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
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginTop: 2 }}>
                    <div style={{ fontSize: "0.85rem", color: "var(--color-success)", fontWeight: 700 }}>
                      Est. seller payout: R{sellerPayout.toFixed(2)}
                    </div>
                    <span style={{ display: "inline-flex", alignItems: "center", padding: "0.15rem 0.5rem", borderRadius: 999, background: `${markupBand.color}12`, color: markupBand.color, fontSize: "0.72rem", fontWeight: 700 }}>
                      {markupBand.label}
                    </span>
                  </div>
                  <div style={{ fontSize: "0.76rem", color: "var(--color-text-muted)", marginTop: 4 }}>
                    Sellers keep {Math.max(0, 100 - platformFeePercent).toFixed(0)}% of markup after fees.
                  </div>

                  {/* Color dots */}
                  {product.sellableColors && product.sellableColors.length > 0 && (
                    <div style={{ display: "flex", gap: 3, marginTop: 6, flexWrap: "wrap" }}>
                      {product.sellableColors.slice(0, 6).map((c, i) => (
                        <div key={i} style={{ width: 14, height: 14, borderRadius: "50%", background: c, border: "1px solid rgba(0,0,0,0.12)" }} title={c} />
                      ))}
                      {product.sellableColors.length > 6 && <span style={{ fontSize: "0.7rem", color: "var(--color-text-muted)", alignSelf: "center" }}>+{product.sellableColors.length - 6}</span>}
                    </div>
                  )}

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
                    <div style={{ display: "flex", gap: "var(--space-2)" }}>
                      {product.status === "published" && storeSlug && (
                        <a href={`/store/${storeSlug}/product/${product.id}`} target="_blank" rel="noopener noreferrer"
                          className="btn-outline btn-sm" style={{ textDecoration: "none", textAlign: "center", flex: 1, fontSize: "0.78rem" }}>
                          Live Preview
                        </a>
                      )}
                      <button type="button" className="btn-outline btn-sm" style={{ fontSize: "0.78rem" }}
                        onClick={async () => {
                          const newId = await vm.addProduct();
                          if (!newId) return;
                          await vm.saveProduct({
                            ...product,
                            id: newId,
                            name: `${product.name} (Copy)`,
                            status: "draft",
                          });
                          addToast("Product duplicated as draft", "success");
                        }}>
                        Duplicate
                      </button>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Bulk Actions Bar */}
      <AnimatePresence>
        {selected.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            style={{
              position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)",
              display: "flex", alignItems: "center", gap: 12,
              padding: "12px 20px", borderRadius: 16,
              background: "var(--color-surface, white)",
              border: "1px solid var(--color-border)",
              boxShadow: "0 12px 40px rgba(0,0,0,0.12), 0 4px 12px rgba(0,0,0,0.06)",
              zIndex: 1000,
              backdropFilter: "blur(16px)",
            }}
          >
            <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--color-text)", whiteSpace: "nowrap" }}>
              {selected.size} selected
            </span>
            <div style={{ width: 1, height: 24, background: "var(--color-border)" }} />
            <button
              type="button"
              className="btn-success btn-sm"
              onClick={() => handleBulkPublish(true)}
              style={{ fontSize: "0.82rem" }}
            >
              Publish
            </button>
            <button
              type="button"
              className="btn-outline btn-sm"
              onClick={() => handleBulkPublish(false)}
              style={{ fontSize: "0.82rem" }}
            >
              Unpublish
            </button>
            <button
              type="button"
              className={`btn-sm ${bulkAction === "delete" ? "btn--danger" : "btn-outline btn--danger"}`}
              onClick={handleBulkDelete}
              style={{ fontSize: "0.82rem" }}
            >
              {bulkAction === "delete" ? "Confirm Delete" : "Delete"}
            </button>
            <div style={{ width: 1, height: 24, background: "var(--color-border)" }} />
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => { clearSelection(); setBulkAction(null); }}
              style={{ fontSize: "0.82rem" }}
            >
              Cancel
            </button>
          </motion.div>
        )}
      </AnimatePresence>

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
              <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>Potential Seller Payout</div>
              <div style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>If every product sells exactly 1 unit at its current markup</div>
            </div>
          </div>
          <div style={{ fontWeight: 800, fontSize: "1.75rem", color: "var(--color-success)" }}>
            R{vm.products.reduce((total, product) => total + (product.markup * (1 - platformFeePercent / 100)), 0).toFixed(2)}
          </div>
        </motion.div>
      )}
    </>
  );
}
