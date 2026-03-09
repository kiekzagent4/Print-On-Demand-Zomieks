import { useCallback, useState, useMemo, useEffect, lazy, Suspense, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { DesignState, DesignExportPayload } from "@zomieks/design-tool";
import { useDashboard } from "../../context/DashboardContext";
import { useAuth } from "../../context/AuthContext";
import { API_BASE as API } from "../../lib/api";

const LazyDesignTool = lazy(() =>
  import("@zomieks/design-tool").then((m) => ({ default: m.DesignTool }))
);

export function DesignPage() {
  const vm = useDashboard();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [pricingSettings, setPricingSettings] = useState({ basePrice: 231, shippingFlat: 100, platformFeePercent: 15 });
  const [availableColors, setAvailableColors] = useState<Array<{ name: string; hex: string }>>([]);

  useEffect(() => {
    fetch(`${API}/pricing-settings`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data) setPricingSettings(data); })
      .catch(() => { /* use defaults */ });

    fetch(`${API}/available-colors`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data?.colors) setAvailableColors(data.colors); })
      .catch(() => { /* use defaults */ });
  }, []);

  const editProductId = searchParams.get("edit");
  const editProduct = useMemo(
    () => (editProductId ? vm.products.find((p) => p.id === editProductId) : null),
    [editProductId, vm.products],
  );

  const [designMarkup, setDesignMarkup] = useState(editProduct?.markup ?? 60);
  const [saving, setSaving] = useState(false);

  /* ---- Listing dialog state --------------------------------------- */
  const pendingPayload = useRef<DesignExportPayload | null>(null);
  const [showListingDialog, setShowListingDialog] = useState(false);
  const [productName, setProductName] = useState(editProduct?.name ?? "");
  const [listingStatus, setListingStatus] = useState<"draft" | "published">(editProduct?.status ?? "draft");

  const initialState = useMemo(() => {
    if (!editProduct) return undefined;
    const base: DesignState = {
      objects: [],
      tshirtColor: editProduct.tshirtColor,
      sellableColors: editProduct.sellableColors,
      previewColor: editProduct.previewColor,
    };
    if (editProduct.designJson) {
      try {
        const parsed = JSON.parse(editProduct.designJson);
        base.objects = parsed.objects ?? [];
        (base as any).canvasJson = editProduct.designJson;
      } catch { /* ignore */ }
    }
    if (editProduct.designJsonBack) {
      try {
        const parsed = JSON.parse(editProduct.designJsonBack);
        base.objects_back = parsed.objects ?? [];
      } catch { /* ignore */ }
    }
    return base;
  }, [editProduct]);

  /* ---- When user clicks "Finish Design", show listing dialog ------- */
  const handleFullExport = useCallback(
    (payload: DesignExportPayload) => {
      pendingPayload.current = payload;
      setShowListingDialog(true);
    },
    [],
  );

  /* ---- Confirm listing: upload assets + save product --------------- */
  const { user } = useAuth();
  const storeSlug = user?.storeSlug;

  const confirmListing = useCallback(
    async () => {
      const payload = pendingPayload.current;
      if (!payload) return;
      setShowListingDialog(false);
      setSaving(true);
      try {
        const { state } = payload;
        const tshirtColor = state.tshirtColor;
        const sellableColors = state.sellableColors ?? ["#FFFFFF", "#1A1A1A"];
        const previewColor = state.previewColor ?? tshirtColor;
        const designJson = JSON.stringify({ objects: state.objects ?? [] });
        const designJsonBack = (state.objects_back && state.objects_back.length > 0)
          ? JSON.stringify({ objects: state.objects_back })
          : null;

        let designText = "";
        try {
          const allObjects: Array<{ type?: string; text?: string }> = [
            ...(state.objects ?? []),
            ...(state.objects_back ?? []),
          ];
          designText = allObjects
            .filter((o) => o.type === "text" && o.text)
            .map((o) => o.text)
            .join(" | ");
        } catch { /* ignore */ }

        let productId = editProductId;
        if (!productId) {
          productId = await vm.addProduct();
          if (!productId) return;
        }

        // Upload all blobs in parallel
        const [designImageUrl, designImageUrlBack, mockupImageUrlFront, mockupImageUrlBack] =
          await Promise.all([
            vm.uploadDesignAsset(payload.frontPrintArea),
            payload.backPrintArea ? vm.uploadDesignAsset(payload.backPrintArea) : Promise.resolve(null),
            vm.uploadDesignAsset(payload.frontMockup),
            payload.backMockup ? vm.uploadDesignAsset(payload.backMockup) : Promise.resolve(null),
          ]);

        if (!designImageUrl || !mockupImageUrlFront) {
          return; // Upload failed
        }

        await vm.saveProduct({
          id: productId,
          name: productName.trim() || "Custom T-Shirt",
          basePrice: pricingSettings.basePrice,
          markup: designMarkup,
          designText,
          designImageUrl,
          designImageUrlBack: designImageUrlBack ?? null,
          designJson,
          designJsonBack,
          mockupImageUrlFront,
          mockupImageUrlBack: mockupImageUrlBack ?? null,
          tshirtColor,
          sellableColors,
          previewColor,
          status: listingStatus,
        });

        navigate("/dashboard/products");
      } finally {
        setSaving(false);
        pendingPayload.current = null;
      }
    },
    [vm, designMarkup, navigate, editProductId, pricingSettings.basePrice, productName, listingStatus],
  );

  return (
    <div style={{
      position: "relative",
      width: "100%",
      /* Fill the entire content area — no inner padding */
      margin: "-var(--space-4, 16px) -var(--space-4, 16px) 0",
      padding: 0,
      minHeight: "calc(100vh - 64px)",
      overflow: "hidden",
    }}>
      {vm.errorMessage && (
        <div style={{
          position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)",
          background: "rgba(239,68,68,0.95)", color: "#fff",
          padding: "8px 20px", borderRadius: 12, fontSize: "0.85rem",
          fontWeight: 600, zIndex: 100, backdropFilter: "blur(8px)",
          boxShadow: "0 4px 16px rgba(239,68,68,0.3)",
        }}>
          {vm.errorMessage}
        </div>
      )}

      <Suspense
        fallback={
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "calc(100vh - 64px)" }}>
            <div className="spinner" />
          </div>
        }
      >
        <LazyDesignTool
          basePrice={pricingSettings.basePrice}
          shippingFlat={pricingSettings.shippingFlat}
          platformFeePercent={pricingSettings.platformFeePercent}
          onFullExport={handleFullExport}
          onMarkupChange={setDesignMarkup}
          initialState={initialState}
          onBack={() => navigate("/dashboard/products")}
          editMode={!!editProduct}
          availableColors={availableColors}
        />
      </Suspense>

      {/* ---- Listing dialog ---------------------------------------- */}
      {showListingDialog && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 300,
            backdropFilter: "blur(4px)",
          }}
          onClick={() => setShowListingDialog(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fff",
              borderRadius: 20,
              padding: "2rem 2.25rem",
              width: "100%",
              maxWidth: 440,
              boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
            }}
          >
            <h2 style={{ margin: "0 0 1.25rem", fontSize: "1.35rem", fontWeight: 800, color: "#1e293b" }}>
              {editProduct ? "Update Listing" : "List Your Product"}
            </h2>

            {/* Product name */}
            <label style={{ display: "block", marginBottom: "1rem" }}>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Product Name
              </span>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g. Bold Statement Tee"
                maxLength={120}
                autoFocus
                style={{
                  display: "block",
                  width: "100%",
                  marginTop: 6,
                  padding: "10px 14px",
                  border: "2px solid #e2e8f0",
                  borderRadius: 12,
                  fontSize: "1rem",
                  outline: "none",
                  transition: "border-color 0.2s",
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = "#7b2cbf"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "#e2e8f0"; }}
              />
            </label>

            {/* Store info */}
            {storeSlug && (
              <div style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: 12,
                padding: "12px 16px",
                marginBottom: "1rem",
                display: "flex",
                alignItems: "center",
                gap: 10,
              }}>
                <span style={{ fontSize: "1.2rem" }}>🏪</span>
                <div>
                  <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    Listed on
                  </div>
                  <div style={{ fontSize: "0.95rem", fontWeight: 700, color: "#1e293b" }}>
                    /store/{storeSlug}
                  </div>
                </div>
              </div>
            )}

            {/* Status toggle */}
            <div style={{ marginBottom: "1.5rem" }}>
              <span style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 8 }}>
                Listing Status
              </span>
              <div style={{ display: "flex", gap: 8 }}>
                {(["draft", "published"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setListingStatus(s)}
                    style={{
                      flex: 1,
                      padding: "10px 0",
                      borderRadius: 12,
                      border: listingStatus === s ? "2px solid #7b2cbf" : "2px solid #e2e8f0",
                      background: listingStatus === s ? "rgba(123,44,191,0.06)" : "#fff",
                      color: listingStatus === s ? "#7b2cbf" : "#64748b",
                      fontWeight: 700,
                      fontSize: "0.9rem",
                      cursor: "pointer",
                      textTransform: "capitalize",
                      transition: "all 0.2s",
                    }}
                  >
                    {s === "draft" ? "📝 Save as Draft" : "🚀 Publish Now"}
                  </button>
                ))}
              </div>
              <p style={{ fontSize: "0.78rem", color: "#94a3b8", margin: "6px 0 0" }}>
                {listingStatus === "draft"
                  ? "Draft products are only visible to you."
                  : "Published products will be live on your store immediately."}
              </p>
            </div>

            {/* Actions */}
            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                onClick={() => setShowListingDialog(false)}
                style={{
                  flex: 1,
                  padding: "12px 0",
                  borderRadius: 12,
                  border: "2px solid #e2e8f0",
                  background: "#fff",
                  color: "#64748b",
                  fontWeight: 700,
                  fontSize: "0.9rem",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmListing}
                disabled={!productName.trim()}
                style={{
                  flex: 2,
                  padding: "12px 0",
                  borderRadius: 12,
                  border: "none",
                  background: !productName.trim() ? "#cbd5e1" : "linear-gradient(135deg, #7b2cbf, #5a189a)",
                  color: "#fff",
                  fontWeight: 700,
                  fontSize: "0.95rem",
                  cursor: !productName.trim() ? "not-allowed" : "pointer",
                  boxShadow: productName.trim() ? "0 4px 16px rgba(123,44,191,0.3)" : "none",
                  transition: "all 0.2s",
                }}
              >
                {editProduct ? "Update Product" : listingStatus === "published" ? "Publish Product" : "Save Product"}
              </button>
            </div>
          </div>
        </div>
      )}

      {saving && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(255,255,255,0.7)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 200,
            backdropFilter: "blur(4px)",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.75rem" }}>
            <div className="spinner" />
            <span style={{ fontWeight: 700, fontSize: "1rem" }}>Saving product...</span>
          </div>
        </div>
      )}
    </div>
  );
}
