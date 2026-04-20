import { useState, useCallback, useEffect, useMemo, useDeferredValue } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useDashboard } from "../../context/DashboardContext";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../components/Toast";
import { API_BASE as API, authFetch } from "../../lib/api";
import { useSampleCart, SampleCartDrawer } from "../../components/SampleCart";
import { FirstSaleSuccessPanel } from "../../components/FirstSaleSuccessPanel";
import { OnboardingWelcomePanel } from "../../components/OnboardingWelcomePanel";
import { ProfitInlay } from "../../components/ProfitInlay";
import { ProfitDisplay } from "@zomieks/design-tool";
import { ProductRowActions } from "./ProductRowActions";

function getMarkupBand(markup: number) {
  if (markup < 80) return { label: "Weak", color: "#dc2626" };
  if (markup < 120) return { label: "Balanced", color: "#d97706" };
  if (markup < 180) return { label: "Healthy", color: "#059669" };
  return { label: "Premium", color: "#2563eb" };
}

export function ProductsPage() {
  const vm = useDashboard();
  const navigate = useNavigate();
  const { user } = useAuth();
  const storeSlug = user?.storeSlug;
  const { addToast } = useToast();
  const sampleCart = useSampleCart();
  const [showSampleCart, setShowSampleCart] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<string | null>(null);

  /* ---- Post-onboarding welcome ------------------------------------ *
   * The onboarding wizard redirects to this page with ?justOnboarded=1 *
   * after the seller completes step 5. We read the flag once on mount *
   * and show a dismissible welcome card above the products grid; the  *
   * flag gets stripped from the URL so a refresh doesn't re-show it.  */
  const [searchParams, setSearchParams] = useSearchParams();
  const [showOnboardingWelcome, setShowOnboardingWelcome] = useState(
    () => searchParams.get("justOnboarded") === "1",
  );
  useEffect(() => {
    if (searchParams.get("justOnboarded") === "1") {
      /* Strip the flag so the URL reads /dashboard/products cleanly
         after the redirect. We keep the welcome state in React so the
         card stays mounted until the user dismisses or navigates. */
      const next = new URLSearchParams(searchParams);
      next.delete("justOnboarded");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const onboardingProduct = showOnboardingWelcome ? vm.products[0] : null;
  const welcomeStoreUrl = storeSlug
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/store/${storeSlug}`
    : "";
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<"all" | "original" | "marketplace" | "samples">("all");
  const [platformFeePercent, setPlatformFeePercent] = useState(15);
  const [shippingFlat, setShippingFlat] = useState(100);
  const [vatRatePercent, setVatRatePercent] = useState(15);

  const isSandbox = !!user?.isSandbox;

  // Sandbox: fetch top product stats from analytics
  const [sandboxTopProducts, setSandboxTopProducts] = useState<Array<{ name: string; sales: number; revenue: number }>>([]);
  useEffect(() => {
    if (!isSandbox) return;
    const controller = new AbortController();
    authFetch(`${API}/seller/analytics`, { signal: controller.signal })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data?.topProducts && Array.isArray(data.topProducts)) {
          setSandboxTopProducts(data.topProducts);
        }
      })
      .catch(() => { /* aborted or network error */ });
    return () => controller.abort();
  }, [isSandbox]);

  const sandboxStatsMap = useMemo(() => {
    if (!isSandbox || sandboxTopProducts.length === 0) return null;
    const map = new Map<string, { sales: number; revenue: number; isTop: boolean }>();
    sandboxTopProducts.forEach((p, i) => {
      map.set(p.name, { sales: p.sales, revenue: p.revenue, isTop: i === 0 });
    });
    return map;
  }, [isSandbox, sandboxTopProducts]);

  // Sample orders tracking
  const [sampleOrders, setSampleOrders] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => {
    if (sourceFilter !== "samples") return;
    const controller = new AbortController();
    authFetch(`${API}/seller/sample-orders`, { signal: controller.signal })
      .then((r) => r.ok ? r.json() : { orders: [] })
      .then((d) => {
        if (controller.signal.aborted) return;
        setSampleOrders((d as { orders: Array<Record<string, unknown>> }).orders || []);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [sourceFilter]);

  // Search, sort, view mode
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "name" | "price-high" | "price-low">("newest");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  // Sample order modal state
  const [sampleProduct, setSampleProduct] = useState<any | null>(null);
  const [sampleSize, setSampleSize] = useState("M");
  const [sampleColor, setSampleColor] = useState("");

  // Track the most recently published product so we can surface the
  // "what to do next" success panel inline at the top of the page.
  // Cleared when the user dismisses or navigates away.
  const [justPublishedId, setJustPublishedId] = useState<string | null>(null);
  const justPublishedProduct = vm.products.find((p) => p.id === justPublishedId) || null;
  const handlePublishProduct = useCallback(
    async (product: typeof vm.products[number]) => {
      try {
        await vm.publishProduct(product, true);
        setJustPublishedId(product.id);
        addToast(`${product.name || "Product"} is live`, "success");
        // Scroll the success panel into view on small screens
        if (typeof window !== "undefined" && window.innerWidth < 900) {
          requestAnimationFrame(() =>
            window.scrollTo({ top: 0, behavior: "smooth" }),
          );
        }
      } catch {
        addToast("Couldn't publish — please try again", "error");
      }
    },
    [vm, addToast],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API}/pricing-settings`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data?.platformFeePercent !== undefined) setPlatformFeePercent(Number(data.platformFeePercent) || 15);
        if (data?.shippingFlat !== undefined) setShippingFlat(Number(data.shippingFlat) || 100);
        if (data?.vatRatePercent !== undefined) setVatRatePercent(Number(data.vatRatePercent) || 15);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        console.warn("Failed to load pricing settings", err);
      });
    return () => controller.abort();
  }, []);

  const toggleSelect = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // Defer the search filter derivation so keystrokes don't block rendering
  // the input itself. For a large catalog this keeps the textbox feeling
  // responsive even while the filter is still updating in the background.
  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Filter-aware product list with search and sort
  const filteredProducts = useMemo(() => {
    let result = vm.products.filter((p: Record<string, unknown>) => {
      if (sourceFilter === "all" || sourceFilter === "samples") return true;
      if (sourceFilter === "original") return (p.source || "original") === "original";
      return p.source === "marketplace";
    });
    // Search filter (uses the deferred value)
    if (deferredSearchQuery.trim()) {
      const q = deferredSearchQuery.toLowerCase();
      result = result.filter((p) => p.name.toLowerCase().includes(q) || p.designText?.toLowerCase().includes(q));
    }
    // Sort (default order from API = newest first)
    if (sortBy === "oldest") result = [...result].reverse();
    else if (sortBy === "name") result = [...result].sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === "price-high") result = [...result].sort((a, b) => (b.basePrice + b.markup) - (a.basePrice + a.markup));
    else if (sortBy === "price-low") result = [...result].sort((a, b) => (a.basePrice + a.markup) - (b.basePrice + b.markup));
    return result;
  }, [vm.products, sourceFilter, deferredSearchQuery, sortBy]);

  const selectAll = useCallback(() => {
    if (selected.size === filteredProducts.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filteredProducts.map((p) => p.id)));
    }
  }, [filteredProducts, selected.size]);

  const clearSelection = useCallback(() => setSelected(new Set()), []);

  const handleBulkPublish = useCallback(async (publish: boolean) => {
    const products = vm.products.filter((p) => selected.has(p.id));
    let count = 0;
    let failures = 0;
    for (const product of products) {
      try {
        await vm.publishProduct(product, publish);
        count++;
      } catch (err) {
        failures++;
        console.warn(`Failed to ${publish ? "publish" : "unpublish"} product ${product.id}`, err);
      }
    }
    if (failures > 0) {
      addToast(`${count} product${count !== 1 ? "s" : ""} ${publish ? "published" : "unpublished"}, ${failures} failed`, "error");
    } else {
      addToast(`${count} product${count !== 1 ? "s" : ""} ${publish ? "published" : "unpublished"}`, "success");
    }
    clearSelection();
  }, [vm, selected, addToast, clearSelection]);

  const handleBulkDelete = useCallback(async () => {
    if (!bulkAction) {
      setBulkAction("delete");
      return;
    }
    const ids = [...selected];
    let count = 0;
    let failures = 0;
    for (const id of ids) {
      try {
        await vm.removeProduct(id);
        count++;
      } catch (err) {
        failures++;
        console.warn(`Failed to delete product ${id}`, err);
      }
    }
    if (failures > 0) {
      addToast(`${count} product${count !== 1 ? "s" : ""} deleted, ${failures} failed`, "error");
    } else {
      addToast(`${count} product${count !== 1 ? "s" : ""} deleted`, "success");
    }
    clearSelection();
    setBulkAction(null);
  }, [vm, selected, addToast, clearSelection, bulkAction]);

  return (
    <>
      {/* Onboarding welcome — shown exactly once after the wizard
          redirects here with ?justOnboarded=1. Fires only if the
          seller actually has a product (they might have skipped the
          design step). Dismissible; doesn't persist across sessions. */}
      {showOnboardingWelcome && onboardingProduct && (
        <OnboardingWelcomePanel
          product={onboardingProduct}
          storeUrl={welcomeStoreUrl}
          onDismiss={() => setShowOnboardingWelcome(false)}
        />
      )}

      {/* Inline first-sale success path — fires the moment a product goes live
          so the seller's dopamine is captured for the share action. Cleared
          on dismiss; doesn't persist across navigation, so it stays a moment-
          of-publish artefact rather than ambient nag. */}
      {justPublishedProduct && storeSlug && !showOnboardingWelcome && (
        <FirstSaleSuccessPanel
          variant="fresh-publish"
          storeName={user?.name || storeSlug || "your store"}
          storeUrl={`${window.location.origin}/store/${storeSlug}`}
          firstProductId={justPublishedProduct.id}
          onDismiss={() => setJustPublishedId(null)}
        />
      )}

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
          <label className="btn-outline btn-sm" style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4, fontSize: "0.82rem" }}>
            CSV Import
            <input type="file" accept=".csv" style={{ display: "none" }} onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const text = await file.text();
              const lines = text.split("\n").filter((l) => l.trim());
              if (lines.length < 2) { addToast("CSV must have header + at least 1 row", "error"); return; }
              const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
              const nameIdx = headers.indexOf("name");
              const markupIdx = headers.indexOf("markup");
              const descIdx = headers.indexOf("description");
              if (nameIdx < 0) { addToast("CSV must have a 'name' column", "error"); return; }
              let created = 0;
              for (let i = 1; i < lines.length && i <= 50; i++) {
                const cols = lines[i].split(",").map((c) => c.trim());
                const name = cols[nameIdx];
                if (!name) continue;
                const id = await vm.addProduct();
                if (!id) break;
                await vm.saveProduct({
                  ...vm.products.find((p) => p.id === id)!,
                  name,
                  markup: markupIdx >= 0 ? Number(cols[markupIdx]) || 60 : 60,
                  description: descIdx >= 0 ? cols[descIdx] || "" : "",
                });
                created++;
              }
              addToast(`Imported ${created} products as drafts`, "success");
              e.target.value = "";
            }} />
          </label>
          <motion.button
            type="button"
            className="btn btn-lg btn-shimmer"
            onClick={() => navigate("/dashboard/products/design")}
            whileHover={{ scale: 1.02, y: -2 }}
            whileTap={{ scale: 0.98 }}
          >
            + New Design
          </motion.button>
          {sampleCart.items.length > 0 && (
            <button type="button" className="btn-outline" onClick={() => setShowSampleCart(true)}
              style={{ position: "relative", padding: "8px 14px", fontSize: "0.82rem" }}>
              &#128722; Sample Cart
              <span style={{ position: "absolute", top: -6, right: -6, width: 20, height: 20, borderRadius: "50%", background: "#ef4444", color: "#fff", fontSize: "0.65rem", fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {sampleCart.items.length}
              </span>
            </button>
          )}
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

      {/* Source filter tabs */}
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
        {([["all", "All"], ["original", "My Designs"], ["marketplace", "Purchased"], ["samples", "Samples"]] as const).map(([key, label]) => (
          <button key={key} type="button" onClick={() => setSourceFilter(key)}
            className={sourceFilter === key ? "btn btn-sm" : "btn-ghost btn-sm"}
            style={{ fontSize: "0.82rem", fontWeight: sourceFilter === key ? 700 : 500 }}>
            {label}
            {key !== "all" && (() => {
              const count = vm.products.filter((p: Record<string, unknown>) => key === "original" ? (p.source || "original") === "original" : (p.source === "marketplace")).length;
              return count > 0 ? ` (${count})` : "";
            })()}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <button type="button" className="btn-ghost btn-sm" style={{ fontSize: "0.82rem" }}
          onClick={() => navigate("/dashboard/marketplace")}>
          Browse Design Hub
        </button>
      </div>

      {/* Search, Sort, View toggle */}
      {sourceFilter !== "samples" && (
        <div style={{ display: "flex", gap: 8, marginBottom: "var(--space-4)", flexWrap: "wrap", alignItems: "center" }}>
          <input
            type="text"
            placeholder="Search products..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              flex: 1, minWidth: 160, padding: "7px 12px", borderRadius: 8,
              border: "1px solid var(--color-border, #e5e7eb)", fontSize: "0.82rem",
              outline: "none", background: "var(--color-surface, #fff)",
            }}
          />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            style={{
              padding: "7px 10px", borderRadius: 8, fontSize: "0.78rem",
              border: "1px solid var(--color-border, #e5e7eb)", background: "var(--color-surface, #fff)",
              color: "var(--color-text)", cursor: "pointer",
            }}
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="name">Name A-Z</option>
            <option value="price-high">Price: High-Low</option>
            <option value="price-low">Price: Low-High</option>
          </select>
          <div style={{ display: "flex", border: "1px solid var(--color-border, #e5e7eb)", borderRadius: 8, overflow: "hidden" }}>
            <button type="button" onClick={() => setViewMode("list")}
              style={{ padding: "6px 10px", border: "none", cursor: "pointer", fontSize: "0.82rem", background: viewMode === "list" ? "var(--color-primary, #6366f1)" : "var(--color-surface, #fff)", color: viewMode === "list" ? "#fff" : "var(--color-text-muted)" }}>
              &#9776;
            </button>
            <button type="button" onClick={() => setViewMode("grid")}
              style={{ padding: "6px 10px", border: "none", borderLeft: "1px solid var(--color-border, #e5e7eb)", cursor: "pointer", fontSize: "0.82rem", background: viewMode === "grid" ? "var(--color-primary, #6366f1)" : "var(--color-surface, #fff)", color: viewMode === "grid" ? "#fff" : "var(--color-text-muted)" }}>
              &#9871;
            </button>
          </div>
        </div>
      )}

      {/* Product List — Accordion */}
      {/* Samples tab — show sample orders instead of products */}
      {sourceFilter === "samples" ? (
        <div className="card" style={{ marginBottom: "var(--space-6)" }}>
          {sampleOrders.length === 0 ? (
            <div style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>
              <div style={{ fontSize: "2.5rem", marginBottom: 8 }}>📦</div>
              <h3 style={{ fontWeight: 700, color: "#374151", marginBottom: 4 }}>No sample orders yet</h3>
              <p style={{ fontSize: "0.85rem" }}>Order a sample from your Products tab to test print quality.</p>
            </div>
          ) : (
            <div>
              <div style={{ padding: "12px 16px", borderBottom: "1px solid #e5e7eb", fontWeight: 600, fontSize: "0.85rem", color: "#374151" }}>
                Your Sample Orders ({sampleOrders.length})
              </div>
              {sampleOrders.map((o) => (
                <div key={String(o.id)} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", borderBottom: "1px solid #f3f4f6" }}>
                  <div style={{ width: 48, height: 48, borderRadius: 8, background: String(o.tshirt_color || "#f3f4f6"), flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {o.mockup_image_url_front ? <img src={String(o.mockup_image_url_front)} alt="" style={{ width: "100%", height: "100%", objectFit: "contain", borderRadius: 8 }} /> : "👕"}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>{String(o.product_name || "Sample")}</div>
                    <div style={{ fontSize: "0.75rem", color: "#6b7280" }}>
                      Size: {String(o.tshirt_size || "M")} · {String(o.order_ref)} · {new Date(String(o.created_at)).toLocaleDateString("en-ZA")}
                    </div>
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <span style={{
                      fontSize: "0.72rem", fontWeight: 600, padding: "2px 8px", borderRadius: 99,
                      background: String(o.fulfillment_status) === "delivered" ? "#dcfce7" : String(o.fulfillment_status) === "shipped" ? "#cffafe" : "#fef3c7",
                      color: String(o.fulfillment_status) === "delivered" ? "#166534" : String(o.fulfillment_status) === "shipped" ? "#0e7490" : "#92400e",
                    }}>
                      {String(o.fulfillment_status || o.status || "pending")}
                    </span>
                    {o.tracking_number ? <div style={{ fontSize: "0.7rem", color: "#6b7280", marginTop: 2 }}>Track: {String(o.tracking_number)}</div> : null}
                  </div>
                  <button type="button" onClick={() => {
                    const product = vm.products.find((p: Record<string, unknown>) => p.id === o.product_id);
                    if (product) { setSampleProduct(product); setSampleSize(String(o.tshirt_size || "M")); setSampleColor(String(o.tshirt_color || "#1A1A1A")); }
                  }} style={{ fontSize: "0.72rem", padding: "4px 10px", borderRadius: 6, border: "1px solid #e5e7eb", background: "#fff", color: "#7c3aed", cursor: "pointer", fontWeight: 600, flexShrink: 0 }}>
                    Reorder
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : vm.loadingProducts ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {[1, 2, 3].map((i) => (
            <div key={i} style={{ height: 72, borderRadius: "var(--radius-lg)", background: "linear-gradient(90deg, var(--color-border-light) 25%, var(--color-surface-hover) 50%, var(--color-border-light) 75%)", backgroundSize: "200% 100%", animation: "ana-shimmer 1.5s infinite" }} />
          ))}
        </div>
      ) : vm.products.length === 0 ? (
        <motion.div
          className="empty-state-enhanced"
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          style={{ textAlign: "center" }}
        >
          <div className="empty-state-enhanced__icon">👕</div>
          <h3 className="empty-state-enhanced__title">Your first product is one design away</h3>
          <p className="empty-state-enhanced__desc">
            Set a markup, hit publish, and your store has something to sell. Most sellers price their first shirt around <strong style={{ color: "#0f172a" }}>R350</strong> and pocket about <strong style={{ color: "#16a34a" }}>R170</strong> per sale.
          </p>

          {/* Inline profit micro-explainer — same maths used everywhere else */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
              justifyContent: "center",
              margin: "16px auto 24px",
              padding: "10px 16px",
              borderRadius: 12,
              background: "#f8fafc",
              border: "1px solid #e5e7eb",
              fontSize: "0.82rem",
              color: "#475569",
            }}
          >
            <span><strong style={{ color: "#0f172a" }}>R350</strong> sale</span>
            <span aria-hidden style={{ color: "#cbd5e1" }}>−</span>
            <span><strong style={{ color: "#0f172a" }}>R150</strong> print &amp; ship</span>
            <span aria-hidden style={{ color: "#cbd5e1" }}>−</span>
            <span><strong style={{ color: "#0f172a" }}>R30</strong> platform fee</span>
            <span aria-hidden style={{ color: "#cbd5e1" }}>=</span>
            <span style={{ color: "#16a34a", fontWeight: 800 }}>R170 you keep</span>
          </div>

          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            <motion.button
              type="button"
              className="btn btn-lg btn-shimmer"
              onClick={() => navigate("/dashboard/products/design")}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
            >
              Create your first design
            </motion.button>
            <button
              type="button"
              className="btn-outline"
              onClick={() => navigate("/dashboard/onboarding")}
              style={{ padding: "0 18px" }}
            >
              Use the quick-start wizard
            </button>
          </div>

          <p style={{ marginTop: 18, fontSize: "0.75rem", color: "#94a3b8" }}>
            No stock. We print and ship every order. You keep the profit.
          </p>
        </motion.div>
      ) : (
        <>
        {/* Grid view */}
        {viewMode === "grid" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 16, marginBottom: "var(--space-6)" }}>
            {filteredProducts.map((product) => {
              const salePrice = product.basePrice + product.markup;
              return (
                <div key={product.id} className="card" style={{ padding: 0, overflow: "hidden", cursor: "pointer", transition: "box-shadow 0.2s" }}
                  onClick={() => navigate(`/dashboard/products/design?edit=${product.id}`)}>
                  <div style={{ width: "100%", aspectRatio: "1", background: "#f8fafc", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                    {product.mockupImageUrlFront ? (
                      <img src={product.mockupImageUrlFront} alt={product.name} width={400} height={400} style={{ width: "100%", height: "100%", objectFit: "contain" }} loading="lazy" decoding="async" />
                    ) : product.designImageUrl ? (
                      <img src={product.designImageUrl} alt={product.name} width={400} height={400} style={{ width: "100%", height: "100%", objectFit: "contain" }} loading="lazy" decoding="async" />
                    ) : (
                      <span style={{ fontSize: "2.5rem", color: "#cbd5e1" }}>&#128085;</span>
                    )}
                  </div>
                  <div style={{ padding: "10px 12px" }}>
                    <div style={{ fontWeight: 600, fontSize: "0.82rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{product.name}</div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                      <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--color-primary, #6366f1)" }}>R{salePrice.toFixed(2)}</span>
                      <span className={product.status === "published" ? "badge badge--published" : "badge badge--draft"} style={{ fontSize: "0.65rem" }}>{product.status}</span>
                    </div>
                    {/* "You earn R___ per sale" pill — the single-source profit
                        inlay so every grid card uses the same formula as the
                        rest of the app. */}
                    <div style={{ marginTop: 6 }}>
                      <ProfitInlay basePrice={product.basePrice} markup={product.markup} feeRate={platformFeePercent / 100} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* List view */}
        {viewMode === "list" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
          {filteredProducts.map((product) => {
            const salePrice = product.basePrice + product.markup;
            const platformFee = product.markup * (platformFeePercent / 100);
            const sellerPayout = product.markup - platformFee;
            // Prices are VAT-inclusive; extract included VAT (same formula as checkout API)
            const customerPays = salePrice + shippingFlat;
            const vatAmount = customerPays * (vatRatePercent / (100 + vatRatePercent));
            const markupBand = getMarkupBand(product.markup);
            const insight = vm.productInsights[product.id];
            const isSelected = selected.has(product.id);
            const isExpanded = expandedId === product.id;

            return (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  borderRadius: "var(--radius-lg)",
                  border: isSelected ? "2px solid var(--color-primary)" : "1px solid var(--color-border-light)",
                  background: "var(--color-surface, white)",
                  overflow: "hidden",
                  transition: "border 0.15s ease, box-shadow 0.15s ease",
                  boxShadow: isExpanded ? "0 4px 16px rgba(0,0,0,0.06)" : "none",
                }}
              >
                {/* Accordion Header — always visible */}
                <div
                  onClick={() => setExpandedId(isExpanded ? null : product.id)}
                  style={{
                    display: "flex", alignItems: "center", gap: "1rem",
                    padding: "0.75rem 1rem", cursor: "pointer",
                    background: isExpanded ? "var(--color-surface-hover)" : "transparent",
                    transition: "background 0.15s",
                  }}
                >
                  {/* Checkbox */}
                  <label onClick={(e) => e.stopPropagation()} style={{ cursor: "pointer", flexShrink: 0 }}>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(product.id)}
                      style={{ width: 16, height: 16, accentColor: "var(--color-primary)" }}
                    />
                  </label>

                  {/* Thumbnail */}
                  <div style={{ width: 48, height: 48, flexShrink: 0, borderRadius: "var(--radius-sm)", overflow: "hidden", background: "var(--color-surface-hover)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {product.mockupImageUrlFront ? (
                      <img src={product.mockupImageUrlFront} alt="" width={48} height={48} style={{ width: 48, height: 48, objectFit: "contain" }} loading="lazy" decoding="async" />
                    ) : product.designImageUrl ? (
                      <img src={product.designImageUrl} alt="" width={48} height={48} style={{ width: 48, height: 48, objectFit: "contain" }} loading="lazy" decoding="async" />
                    ) : (
                      <span style={{ fontSize: "1.5rem", color: "#cbd5e1" }}>👕</span>
                    )}
                  </div>

                  {/* Name + status */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: "0.92rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {product.name}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: 2 }}>
                      <span className={`badge badge--${product.status || "draft"}`} style={{ fontSize: "0.68rem", padding: "1px 8px" }}>
                        {product.status || "draft"}
                      </span>
                      {(product as any).source === "marketplace" && (
                        <span style={{ fontSize: "0.62rem", padding: "1px 6px", borderRadius: 4, background: "rgba(124,58,237,0.08)", color: "#7c3aed", fontWeight: 600 }}>Purchased</span>
                      )}
                      {product.sellableColors && product.sellableColors.length > 0 && (
                        <div style={{ display: "flex", gap: 2 }}>
                          {product.sellableColors.slice(0, 4).map((c, i) => (
                            <div key={i} style={{ width: 10, height: 10, borderRadius: "50%", background: c, border: "1px solid rgba(0,0,0,0.1)" }} />
                          ))}
                          {product.sellableColors.length > 4 && <span style={{ fontSize: "0.65rem", color: "var(--color-text-muted)" }}>+{product.sellableColors.length - 4}</span>}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Sandbox sales stats */}
                  {sandboxStatsMap && (() => {
                    const stats = sandboxStatsMap.get(product.name);
                    if (!stats) return null;
                    return (
                      <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexShrink: 0 }}>
                        <span style={{
                          fontSize: "0.72rem", fontWeight: 600, padding: "2px 8px",
                          borderRadius: 999, background: "rgba(37,99,235,0.08)", color: "#2563eb",
                        }}>
                          {stats.sales} orders
                        </span>
                        <span style={{ fontSize: "0.72rem", fontWeight: 600, color: "#059669" }}>
                          R{stats.revenue.toLocaleString()}
                        </span>
                        {stats.isTop && (
                          <span style={{
                            fontSize: "0.65rem", fontWeight: 700, padding: "1px 6px",
                            borderRadius: 999, background: "rgba(245,158,11,0.1)", color: "#b45309",
                            border: "1px solid rgba(245,158,11,0.2)",
                          }}>
                            Top Seller
                          </span>
                        )}
                      </div>
                    );
                  })()}

                  {/* Sale price */}
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: "1rem" }}>R{salePrice.toFixed(2)}</div>
                    <div style={{ fontSize: "0.72rem", color: "var(--color-success)", fontWeight: 600 }}>
                      You earn: R{sellerPayout.toFixed(2)}
                    </div>
                  </div>

                  {/* Chevron */}
                  <motion.div
                    animate={{ rotate: isExpanded ? 180 : 0 }}
                    transition={{ duration: 0.2 }}
                    style={{ flexShrink: 0, color: "var(--color-text-muted)" }}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="6 9 12 15 18 9"/>
                    </svg>
                  </motion.div>
                </div>

                {/* Accordion Body — expanded */}
                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                      style={{ overflow: "hidden" }}
                    >
                      <div style={{ padding: "0 1rem 1rem", display: "flex", gap: "1.5rem", flexWrap: "wrap" }}>
                        {/* Product image */}
                        <div style={{ width: "min(180px, 40%)", flexShrink: 0, display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: "0.5rem" }}>
                          {product.mockupImageUrlFront ? (
                            <img src={product.mockupImageUrlFront} alt={product.name} width={180} height={180} style={{ maxWidth: 180, width: "100%", height: "auto", objectFit: "contain", borderRadius: "var(--radius-md)" }} loading="lazy" decoding="async" />
                          ) : product.designImageUrl ? (
                            <img src={product.designImageUrl} alt={product.name} width={180} height={180} style={{ maxWidth: 180, width: "100%", height: "auto", objectFit: "contain", borderRadius: "var(--radius-md)" }} loading="lazy" decoding="async" />
                          ) : (
                            <div style={{ width: 180, height: 180, display: "flex", alignItems: "center", justifyContent: "center", background: "#edeff1", borderRadius: "var(--radius-md)" }}>
                              <span style={{ fontSize: "3rem", color: "#cbd5e1" }}>👕</span>
                            </div>
                          )}
                        </div>

                        {/* Pricing breakdown + Actions */}
                        <div style={{ flex: 1, minWidth: 240 }}>
                          {/* Price Breakdown Table */}
                          <div style={{
                            background: "var(--color-surface-hover)",
                            borderRadius: "var(--radius-md)",
                            padding: "0.75rem 1rem",
                            marginBottom: "1rem",
                            fontSize: "0.84rem",
                          }}>
                            <div style={{ fontWeight: 700, fontSize: "0.78rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--color-text-muted)", marginBottom: "0.5rem" }}>
                              Cost Breakdown
                            </div>
                            <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                              <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "var(--color-text-muted)" }}>Product base (shirt + print)</span>
                                <span style={{ fontWeight: 600 }}>R{product.basePrice.toFixed(2)}</span>
                              </div>
                              <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "var(--color-text-muted)" }}>Your markup</span>
                                <span style={{ fontWeight: 600, color: markupBand.color }}>
                                  R{product.markup.toFixed(2)}
                                  <span style={{ fontSize: "0.7rem", marginLeft: 4, padding: "1px 6px", borderRadius: 999, background: `${markupBand.color}12` }}>
                                    {markupBand.label}
                                  </span>
                                </span>
                              </div>
                              <div style={{ borderTop: "1px dashed var(--color-border)", margin: "0.25rem 0" }} />
                              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                                <span>Sale price</span>
                                <span>R{salePrice.toFixed(2)}</span>
                              </div>
                              <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "var(--color-text-muted)" }}>VAT ({vatRatePercent}%)</span>
                                <span>R{vatAmount.toFixed(2)}</span>
                              </div>
                              <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "var(--color-text-muted)" }}>Shipping</span>
                                <span>R{shippingFlat.toFixed(2)}</span>
                              </div>
                              <div style={{ borderTop: "1px solid var(--color-border)", margin: "0.25rem 0" }} />
                              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                                <span>Customer pays</span>
                                <span>R{customerPays.toFixed(2)}</span>
                              </div>
                            </div>

                            {/* Seller earning highlight */}
                            <div style={{
                              marginTop: "0.75rem",
                              padding: "0.5rem 0.75rem",
                              borderRadius: "var(--radius-sm)",
                              background: "linear-gradient(135deg, rgba(16,185,129,0.08), rgba(20,184,166,0.05))",
                              border: "1px solid rgba(16,185,129,0.15)",
                              display: "flex", justifyContent: "space-between", alignItems: "center",
                            }}>
                              <div>
                                <div style={{ fontWeight: 700, fontSize: "0.85rem", color: "var(--color-success)" }}>Your payout per sale</div>
                                <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)" }}>
                                  Markup R{product.markup.toFixed(2)} − {platformFeePercent}% platform fee (R{platformFee.toFixed(2)})
                                </div>
                              </div>
                              <div style={{ fontWeight: 800, fontSize: "1.25rem", color: "var(--color-success)" }}>
                                R{sellerPayout.toFixed(2)}
                              </div>
                            </div>
                          </div>

                          {insight && insight.order_count > 0 && (
                            <div style={{
                              display: "inline-flex", alignItems: "center", gap: "0.4rem",
                              background: "linear-gradient(135deg, rgba(245,158,11,0.08), rgba(249,115,22,0.06))",
                              padding: "4px 10px", borderRadius: "var(--radius-full)", fontSize: "0.78rem", fontWeight: 600,
                              marginBottom: "0.75rem", border: "1px solid rgba(245,158,11,0.15)", color: "#b45309",
                            }}>
                              <span>★</span> {insight.order_count} orders (R{insight.gross_sales.toFixed(2)})
                            </div>
                          )}

                          {/* Markup adjuster */}
                          <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.75rem" }}>
                            Adjust Markup
                            <div style={{ display: "flex", alignItems: "center" }}>
                              <span style={{ padding: "0.3rem 0.5rem", background: "var(--color-surface-hover)", borderTopLeftRadius: "var(--radius-sm)", borderBottomLeftRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", borderRight: "none", fontSize: "0.8rem" }}>R</span>
                              <input
                                type="number" min={0} step={5}
                                value={product.markup}
                                onChange={(e) => vm.updateProductMarkup(product.id, Number(e.target.value))}
                                style={{ width: "75px", padding: "0.35rem", border: "1px solid var(--color-border)", borderTopRightRadius: "var(--radius-sm)", borderBottomRightRadius: "var(--radius-sm)", fontSize: "0.85rem" }}
                              />
                            </div>
                          </label>
                          {/* Live profit breakdown — shared ProfitDisplay
                              replaces the old 3-span flat row so sellers see
                              the same pricing summary used in the design tool
                              and onboarding wizard. Updates live as the
                              markup input changes. */}
                          <div style={{ marginBottom: 12 }}>
                            <ProfitDisplay
                              basePrice={product.basePrice}
                              markup={product.markup}
                              platformFeePercent={platformFeePercent}
                              density="compact"
                            />
                          </div>

                          {/* Action buttons — extracted to ProductRowActions
                              so each row gets its own private busy state via
                              useAsyncAction. Cross-disables siblings while
                              any one action is in flight. */}
                          <ProductRowActions
                            product={product}
                            storeSlug={storeSlug}
                            onPublish={handlePublishProduct}
                            onPurchaseSample={(p) => {
                              setSampleProduct(p);
                              setSampleSize("M");
                              setSampleColor(p.tshirtColor || p.sellableColors?.[0] || "#FFFFFF");
                            }}
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
        )}
        </>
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

      {/* Sample Order Modal */}
      <AnimatePresence>
        {sampleProduct && (() => {
          const sizes = sampleProduct.availableSizes?.length > 0
            ? sampleProduct.availableSizes
            : ["S", "M", "L", "XL", "2XL", "3XL"];
          const colors = sampleProduct.sellableColors?.length > 0
            ? sampleProduct.sellableColors
            : [sampleProduct.tshirtColor || "#FFFFFF"];
          const sampleTotal = sampleProduct.basePrice + shippingFlat;
          const sampleVat = sampleTotal * (vatRatePercent / (100 + vatRatePercent));
          const COLOR_NAMES: Record<string, string> = {
            "#FFFFFF": "White", "#1A1A1A": "Black", "#2563EB": "Royal Blue",
            "#DC2626": "Red", "#16A34A": "Green", "#7C3AED": "Purple",
            "#F59E0B": "Gold", "#EC4899": "Pink", "#6B7280": "Grey", "#0891B2": "Teal",
          };
          return (
            <motion.div
              key="sample-modal"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{
                position: "fixed", inset: 0, zIndex: 2000,
                background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)",
                display: "flex", alignItems: "center", justifyContent: "center",
                padding: "1rem",
              }}
              onClick={() => setSampleProduct(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
                onClick={(e) => e.stopPropagation()}
                style={{
                  background: "var(--color-surface, white)",
                  borderRadius: "var(--radius-lg, 12px)",
                  border: "1px solid var(--color-border)",
                  boxShadow: "0 24px 80px rgba(0,0,0,0.18)",
                  width: "100%", maxWidth: 440, overflow: "hidden",
                }}
              >
                {/* Modal header */}
                <div style={{ padding: "1.25rem 1.5rem", borderBottom: "1px solid var(--color-border)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>Purchase Sample</h3>
                    <button type="button" onClick={() => setSampleProduct(null)}
                      style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.25rem", color: "var(--color-text-muted)", padding: 4 }}>
                      &times;
                    </button>
                  </div>
                  <p style={{ margin: "0.25rem 0 0", fontSize: "0.82rem", color: "var(--color-text-muted)" }}>
                    Order at base cost for marketing photos &amp; videos
                  </p>
                </div>

                {/* Modal body */}
                <div style={{ padding: "1.25rem 1.5rem" }}>
                  {/* Product info */}
                  <div style={{ display: "flex", gap: "1rem", alignItems: "center", marginBottom: "1.25rem" }}>
                    {(sampleProduct.mockupImageUrlFront || sampleProduct.designImageUrl) && (
                      <img
                        src={sampleProduct.mockupImageUrlFront || sampleProduct.designImageUrl}
                        alt={sampleProduct.name}
                        style={{ width: 64, height: 64, objectFit: "contain", borderRadius: "var(--radius-sm)", background: "var(--color-surface-hover)" }}
                      />
                    )}
                    <div>
                      <div style={{ fontWeight: 600, fontSize: "0.95rem" }}>{sampleProduct.name}</div>
                      <div style={{ fontSize: "0.8rem", color: "var(--color-text-muted)" }}>1 unit at base cost</div>
                    </div>
                  </div>

                  {/* Size selector */}
                  <div style={{ marginBottom: "1rem" }}>
                    <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.4rem" }}>Size</label>
                    <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                      {sizes.map((size: string) => (
                        <button key={size} type="button"
                          onClick={() => setSampleSize(size)}
                          style={{
                            padding: "0.35rem 0.75rem", fontSize: "0.82rem", borderRadius: "var(--radius-sm)",
                            border: sampleSize === size ? "2px solid var(--color-primary, #2563EB)" : "1px solid #d1d5db",
                            background: sampleSize === size ? "rgba(37,99,235,0.08)" : "#f9fafb",
                            color: "#374151",
                            fontWeight: sampleSize === size ? 700 : 400,
                            cursor: "pointer",
                          }}
                        >
                          {size}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Color selector */}
                  {colors.length > 1 && (
                    <div style={{ marginBottom: "1rem" }}>
                      <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.4rem" }}>Color</label>
                      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                        {colors.map((color: string) => (
                          <button key={color} type="button"
                            onClick={() => setSampleColor(color)}
                            title={COLOR_NAMES[color] || color}
                            style={{
                              width: 32, height: 32, borderRadius: "50%", cursor: "pointer",
                              background: color,
                              border: sampleColor === color ? "3px solid var(--color-primary, #2563EB)" : "2px solid var(--color-border)",
                              outline: sampleColor === color ? "2px solid rgba(37,99,235,0.3)" : "none",
                              outlineOffset: 2,
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Cost breakdown */}
                  <div style={{
                    background: "var(--color-surface-hover, #f9fafb)", borderRadius: "var(--radius-sm)",
                    padding: "0.75rem 1rem", fontSize: "0.85rem", marginBottom: "1rem",
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.3rem" }}>
                      <span>Base cost</span>
                      <span>R{sampleProduct.basePrice.toFixed(2)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.3rem", color: "var(--color-text-muted)" }}>
                      <span>Shipping</span>
                      <span>R{shippingFlat.toFixed(2)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.3rem", color: "var(--color-text-muted)", fontSize: "0.8rem" }}>
                      <span>Incl. VAT ({vatRatePercent}%)</span>
                      <span>R{sampleVat.toFixed(2)}</span>
                    </div>
                    <div style={{ borderTop: "1px solid var(--color-border)", margin: "0.4rem 0" }} />
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                      <span>Total</span>
                      <span>R{sampleTotal.toFixed(2)}</span>
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginTop: "0.3rem" }}>
                      No markup — you pay only the production &amp; shipping cost
                    </div>
                  </div>
                </div>

                {/* Modal footer */}
                <div style={{ padding: "1rem 1.5rem", borderTop: "1px solid var(--color-border)", display: "flex", gap: "0.75rem", justifyContent: "flex-end" }}>
                  <button type="button" className="btn-outline btn-sm" onClick={() => setSampleProduct(null)}>Cancel</button>
                  <button type="button" className="btn btn-sm"
                    onClick={() => {
                      const params = new URLSearchParams({
                        sample: "1",
                        productId: sampleProduct.id,
                        size: sampleSize,
                        color: sampleColor || sampleProduct.tshirtColor || "#FFFFFF",
                      });
                      navigate(`/checkout?${params.toString()}`);
                    }}>
                    Buy Now
                  </button>
                  <button type="button" className="btn-outline"
                    style={{ padding: "12px 24px", borderRadius: 10, fontWeight: 600, fontSize: "0.85rem" }}
                    onClick={() => {
                      sampleCart.addItem({
                        productId: sampleProduct.id,
                        productName: sampleProduct.name,
                        basePrice: sampleProduct.basePrice,
                        size: sampleSize,
                        color: sampleColor || sampleProduct.tshirtColor || "#FFFFFF",
                        imageUrl: sampleProduct.mockupImageUrlFront || sampleProduct.designImageUrl || "",
                      });
                      setSampleProduct(null);
                      addToast("Added to sample cart", "success");
                    }}>
                    Add to Cart
                  </button>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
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
      {/* Sample Cart Drawer */}
      {showSampleCart && (
        <SampleCartDrawer
          items={sampleCart.items}
          subtotal={sampleCart.subtotal}
          shipping={sampleCart.shipping}
          rushDelivery={sampleCart.rushDelivery}
          onToggleRush={sampleCart.toggleRush}
          onRemove={sampleCart.removeItem}
          onCheckout={() => {
            navigate("/checkout?sample=batch");
            setShowSampleCart(false);
          }}
          onClose={() => setShowSampleCart(false)}
        />
      )}
    </>
  );
}
