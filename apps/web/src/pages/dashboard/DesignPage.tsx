import { useCallback, useState, useMemo, useEffect, lazy, Suspense } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { DesignState, DesignExportPayload } from "@zomieks/design-tool";
import { useDashboard } from "../../context/DashboardContext";
import { API_BASE as API } from "../../lib/api";

const LazyDesignTool = lazy(() =>
  import("@zomieks/design-tool").then((m) => ({ default: m.DesignTool }))
);

export function DesignPage() {
  const vm = useDashboard();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [pricingSettings, setPricingSettings] = useState({ basePrice: 231, shippingFlat: 100, platformFeePercent: 15 });

  useEffect(() => {
    fetch(`${API}/pricing-settings`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data) setPricingSettings(data); })
      .catch(() => { /* use defaults */ });
  }, []);

  const editProductId = searchParams.get("edit");
  const editProduct = useMemo(
    () => (editProductId ? vm.products.find((p) => p.id === editProductId) : null),
    [editProductId, vm.products],
  );

  const [designMarkup, setDesignMarkup] = useState(editProduct?.markup ?? 60);
  const [saving, setSaving] = useState(false);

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

  const handleFullExport = useCallback(
    async (payload: DesignExportPayload) => {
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
          name: editProduct?.name ?? "Custom T-Shirt",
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
          status: editProduct?.status ?? "draft",
        });

        navigate("/dashboard/products");
      } finally {
        setSaving(false);
      }
    },
    [vm, designMarkup, navigate, editProductId, editProduct, pricingSettings.basePrice],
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
        />
      </Suspense>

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
