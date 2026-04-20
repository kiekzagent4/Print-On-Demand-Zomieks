import { useCallback, useState, useMemo, useEffect, lazy, Suspense, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { DesignState, DesignExportPayload } from "@zomieks/design-tool";
import { ProfitDisplay } from "@zomieks/design-tool";
import { useDashboard } from "../../context/DashboardContext";
import { useAuth, refreshAccessToken } from "../../context/AuthContext";
import { API_BASE as API, authFetch } from "../../lib/api";
import { computeThumbhashFromBlob } from "../../lib/thumbhash";
import { generateMockupPresetVariants } from "../../lib/presetVariants";
import { generateProductOgImage } from "../../lib/ogImage";
import SupplierPicker from "../../components/SupplierPicker";

// Dev-mode HUD over the design tool — enabled in dev, on ?diag=1, or via
// localStorage flag. Lazy-loaded so the diagnostics bundle is only fetched
// when the HUD is actually shown.
const LazyDesignToolDiagnostics = lazy(() =>
  import("../../components/DesignToolDiagnostics")
);

const LazyDesignTool = lazy(() =>
  import("@zomieks/design-tool").then((m) => ({ default: m.DesignTool }))
);

type TemplateView = { id: string; viewName: string; mockupUrl: string; safezoneJson: string | null };
type TemplateColor = { id: string; colorName: string; hexCode: string };
type TemplateSize = { id: string; sizeCode: string; displayName: string };
type TemplateMockup = { id: string; viewName: string; colorId: string; mockupUrl: string };
type ProductTemplate = {
  id: string;
  name: string;
  description: string | null;
  basePriceZar: number | null;
  views: TemplateView[];
  colors: TemplateColor[];
  sizes: TemplateSize[];
  mockups?: TemplateMockup[];
};

export function DesignPage() {
  const vm = useDashboard();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [pricingSettings, setPricingSettings] = useState({ basePrice: 231, shippingFlat: 100, platformFeePercent: 15 });
  const [availableColors, setAvailableColors] = useState<Array<{ name: string; hex: string }>>([]);
  const [templates, setTemplates] = useState<ProductTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<ProductTemplate | null>(null);
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [showSupplierPicker, setShowSupplierPicker] = useState(false);
  const [templatesLoaded, setTemplatesLoaded] = useState(false);
  const [selectedPartnerId, setSelectedPartnerId] = useState<string | null>(null);
  const [selectedPartnerTemplateId, setSelectedPartnerTemplateId] = useState<string | null>(null);
  const [partnerShippingPrice, setPartnerShippingPrice] = useState<number>(80);
  const [partnerSellerFeePct, setPartnerSellerFeePct] = useState<number>(10);

  useEffect(() => {
    const editParam = searchParams.get("edit");
    const controller = new AbortController();
    Promise.all([
      fetch(`${API}/pricing-settings`, { signal: controller.signal }).then((r) => r.ok ? r.json() : null).catch(() => null),
      fetch(`${API}/available-colors`, { signal: controller.signal }).then((r) => r.ok ? r.json() : null).catch(() => null),
      fetch(`${API}/seller/templates`, { signal: controller.signal }).then((r) => r.ok ? r.json() : null).catch(() => null),
    ]).then(([pricingData, colorsData, templatesData]) => {
      if (controller.signal.aborted) return;
      if (pricingData) setPricingSettings(pricingData);
      if (colorsData?.colors) setAvailableColors(colorsData.colors);
      if (templatesData?.templates) {
        setTemplates(templatesData.templates);
        if (!editParam && templatesData.templates.length > 0) {
          // Show template picker for new designs so sellers can pick a product type
          setShowTemplatePicker(true);
        }
        // Only show supplier picker if there are partner templates available
        // (skip it entirely if no printing partners are configured)
      }
      setTemplatesLoaded(true);
    });
    return () => controller.abort();
  }, []);

  const editProductId = searchParams.get("edit");
  const [duplicatedId, setDuplicatedId] = useState<string | null>(null);
  const hasDuplicated = useRef(false);

  const resolvedEditId = duplicatedId || editProductId;
  const editProduct = useMemo(
    () => (resolvedEditId ? vm.products.find((p) => p.id === resolvedEditId) : null),
    [resolvedEditId, vm.products],
  );

  // Auto-select the matching template when editing a product that has a templateId
  useEffect(() => {
    if (!editProduct?.templateId || !templates.length || selectedTemplate) return;
    const match = templates.find((t) => t.id === editProduct.templateId);
    if (match) setSelectedTemplate(match);
  }, [editProduct, templates, selectedTemplate]);

  // Auto-duplicate marketplace-purchased designs so the original stays intact
  useEffect(() => {
    if (!editProductId || hasDuplicated.current || duplicatedId) return;
    const product = vm.products.find((p) => p.id === editProductId);
    if (!product || product.source !== "marketplace") return;

    hasDuplicated.current = true;
    (async () => {
      const newId = await vm.addProduct();
      if (!newId) return;
      // Copy the original product's data into the new draft
      await vm.saveProduct({
        id: newId,
        name: `${product.name} (edited)`,
        description: product.description,
        basePrice: product.basePrice,
        markup: product.markup,
        designText: product.designText,
        designImageUrl: product.designImageUrl,
        designImageUrlBack: product.designImageUrlBack,
        designJson: product.designJson,
        designJsonBack: product.designJsonBack,
        mockupImageUrlFront: product.mockupImageUrlFront,
        mockupImageUrlBack: product.mockupImageUrlBack,
        tshirtColor: product.tshirtColor,
        sellableColors: product.sellableColors,
        previewColor: product.previewColor,
        availableSizes: product.availableSizes,
        templateId: product.templateId,
        status: "draft",
      });
      setDuplicatedId(newId);
    })();
  }, [editProductId, vm, duplicatedId]);

  // Use template base price if available, otherwise global
  const activeBasePrice = selectedTemplate?.basePriceZar ?? pricingSettings.basePrice;

  const [designMarkup, setDesignMarkup] = useState(editProduct?.markup ?? 60);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);

  /* ---- Product name/description (declared before auto-save useEffect) ---- */
  const [productName, setProductName] = useState(editProduct?.name ?? "");
  const [productDescription, setProductDescription] = useState(editProduct?.description ?? "");
  // Holds restored design canvas state from autosave (set by handleRestoreAutoSave)
  const [restoredDesignState, setRestoredDesignState] = useState<any>(undefined);

  /* ---- Auto-save to localStorage ---------------------------------- */
  const AUTO_SAVE_KEY = `zomieks_autosave_${editProductId || "new"}`;
  const [autoSaveStatus, setAutoSaveStatus] = useState<"saved" | "unsaved" | "restored" | null>(null);
  const [showRestorePrompt, setShowRestorePrompt] = useState(false);
  const lastDesignStateRef = useRef<DesignState | null>(null);

  // Check for unsaved work on load
  useEffect(() => {
    if (editProduct) return; // Don't restore for edits
    try {
      const saved = localStorage.getItem(AUTO_SAVE_KEY);
      if (saved) setShowRestorePrompt(true);
    } catch { /* ignore */ }
  }, []);

  // Auto-save every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      const state = lastDesignStateRef.current;
      if (!state) return;
      try {
        localStorage.setItem(AUTO_SAVE_KEY, JSON.stringify({
          state,
          markup: designMarkup,
          productName,
          productDescription,
          templateId: selectedTemplate?.id || null,
          savedAt: Date.now(),
        }));
        setAutoSaveStatus("saved");
        setTimeout(() => setAutoSaveStatus(null), 2000);
      } catch { /* storage full */ }
    }, 30000);
    return () => clearInterval(interval);
  }, [designMarkup, productName, productDescription, selectedTemplate]);

  // Capture design state changes from DesignTool
  const handleDesignStateChange = useCallback((state: DesignState) => {
    lastDesignStateRef.current = state;
    setAutoSaveStatus("unsaved");
  }, []);

  const handleRestoreAutoSave = useCallback(() => {
    try {
      const saved = localStorage.getItem(AUTO_SAVE_KEY);
      if (saved) {
        const data = JSON.parse(saved);
        if (data.productName) setProductName(data.productName);
        if (data.productDescription) setProductDescription(data.productDescription);
        if (data.markup) setDesignMarkup(data.markup);
        // Restore the actual design canvas state (front/back objects, colors)
        if (data.state) {
          setRestoredDesignState(data.state);
        }
        setAutoSaveStatus("restored");
      }
    } catch { /* ignore */ }
    setShowRestorePrompt(false);
  }, []);

  const handleDismissAutoSave = useCallback(() => {
    setShowRestorePrompt(false);
    try { localStorage.removeItem(AUTO_SAVE_KEY); } catch { /* ignore */ }
  }, []);

  /* ---- Listing dialog state --------------------------------------- */
  const pendingPayload = useRef<DesignExportPayload | null>(null);
  const [showListingDialog, setShowListingDialog] = useState(false);
  const [listingStatus, setListingStatus] = useState<"draft" | "published">(editProduct?.status ?? "draft");
  const [listingTags, setListingTags] = useState(editProduct?.tags?.join(", ") ?? "");
  const [listingCollections, setListingCollections] = useState<string[]>(editProduct?.collectionIds ?? []);
  const [availableCollections, setAvailableCollections] = useState<{id: string; name: string}[]>([]);

  // Fetch seller collections when the listing dialog opens
  useEffect(() => {
    if (!showListingDialog) return;
    const controller = new AbortController();
    fetch(`${API}/seller/collections`, { credentials: "include", signal: controller.signal })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data?.collections) setAvailableCollections(data.collections);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        console.warn("Failed to load collections");
      });
    return () => controller.abort();
  }, [showListingDialog]);

  // Design Hub state
  const [showDesignHubDialog, setShowDesignHubDialog] = useState(false);
  const [hubName, setHubName] = useState("");
  const [hubDescription, setHubDescription] = useState("");
  const [hubPrice, setHubPrice] = useState("");
  const [hubCategory, setHubCategory] = useState("general");
  const [hubSubmitting, setHubSubmitting] = useState(false);

  // Colors from selected template override global colors
  const templateColors = useMemo(() => {
    if (selectedTemplate && selectedTemplate.colors.length > 0) {
      return selectedTemplate.colors.map((c) => ({ name: c.colorName, hex: c.hexCode }));
    }
    return availableColors;
  }, [selectedTemplate, availableColors]);

  const templateSafezones = useMemo(() => {
    if (!selectedTemplate) return null;
    const zones: Record<string, { x: number; y: number; width: number; height: number }> = {};
    for (const v of selectedTemplate.views) {
      if (v.safezoneJson) {
        try {
          const parsed = JSON.parse(v.safezoneJson);
          if (parsed && typeof parsed.x === "number") {
            zones[v.viewName] = parsed;
          }
        } catch { /* ignore */ }
      }
    }
    return Object.keys(zones).length > 0 ? zones : null;
  }, [selectedTemplate]);

  // Build mockup image map: "front|#ffffff" → full URL
  // Eagerly preload images via <link rel="preload"> so they're cached before the canvas engine mounts
  const templateMockupImages = useMemo(() => {
    if (!selectedTemplate || !selectedTemplate.colors.length) return null;

    const resolveUrl = (raw: string) => {
      if (raw.startsWith("data:")) return raw;
      // Strip absolute origin to get relative path, then prepend API base for proxy
      if (raw.startsWith("http://") || raw.startsWith("https://")) {
        try { raw = new URL(raw).pathname; } catch { /* keep as-is */ }
      }
      return raw.startsWith("/api") ? raw : `${API}${raw}`;
    };

    const colorIdToHex: Record<string, string> = {};
    for (const c of selectedTemplate.colors) colorIdToHex[c.id] = c.hexCode.toLowerCase();
    const allHexes = selectedTemplate.colors.map((c) => c.hexCode.toLowerCase());

    const map: Record<string, string> = {};

    if (selectedTemplate.mockups?.length) {
      // Use per-color mockups from template_mockups table
      for (const m of selectedTemplate.mockups) {
        const hex = colorIdToHex[m.colorId];
        if (hex && m.mockupUrl) {
          map[`${m.viewName}|${hex}`] = resolveUrl(m.mockupUrl);
        }
      }
    }

    // Fall back to view-level mockups for any view+color combos not yet in the map
    for (const v of selectedTemplate.views) {
      if (!v.mockupUrl) continue;
      const url = resolveUrl(v.mockupUrl);
      for (const hex of allHexes) {
        const key = `${v.viewName}|${hex}`;
        if (!map[key]) {
          map[key] = url;
        }
      }
    }

    // Preload all mockup images immediately so they're in the browser cache
    for (const url of Object.values(map)) {
      if (url.startsWith("data:")) continue;
      if (!document.querySelector(`link[rel="preload"][href="${CSS.escape(url)}"]`)) {
        const link = document.createElement("link");
        link.rel = "preload";
        link.as = "image";
        link.href = url;
        // Only set crossOrigin for truly external URLs
        if (url.startsWith("http") && !url.includes(window.location.host)) {
          link.crossOrigin = "anonymous";
        }
        document.head.appendChild(link);
      }
    }
    return Object.keys(map).length > 0 ? map : null;
  }, [selectedTemplate]);

  const initialState = useMemo(() => {
    // If autosave was restored, use that state for the canvas
    if (restoredDesignState) {
      return restoredDesignState;
    }
    if (!editProduct) return undefined;
    const base: DesignState & { canvasJson?: string } = {
      objects: [],
      tshirtColor: editProduct.tshirtColor,
      sellableColors: editProduct.sellableColors,
      previewColor: editProduct.previewColor,
    };
    if (editProduct.designJson) {
      try {
        const parsed = JSON.parse(editProduct.designJson);
        base.objects = parsed.objects ?? [];
        base.canvasJson = editProduct.designJson;
      } catch { /* ignore */ }
    }
    if (editProduct.designJsonBack) {
      try {
        const parsed = JSON.parse(editProduct.designJsonBack);
        base.objects_back = parsed.objects ?? [];
      } catch { /* ignore */ }
    }
    return base;
  }, [editProduct, restoredDesignState]);

  /* ---- Template selection ----------------------------------------- */
  const handleSelectTemplate = (template: ProductTemplate) => {
    setSelectedTemplate(template);
    setShowTemplatePicker(false);
  };

  const handleSkipTemplate = () => {
    setSelectedTemplate(null);
    setShowTemplatePicker(false);
  };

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
      setSaveError("");
      try {
        const { state } = payload;
        const tshirtColor = state.tshirtColor;
        const fallbackSellable = templateColors.length > 0
          ? templateColors.map((c) => c.hex)
          : ["#FFFFFF", "#1A1A1A"];
        const sellableColors = state.sellableColors ?? fallbackSellable;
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

        // Available sizes from template
        const availableSizes = selectedTemplate?.sizes.length
          ? selectedTemplate.sizes.map((s) => s.sizeCode)
          : ["S", "M", "L", "XL", "2XL", "3XL"];

        let productId = resolvedEditId;
        if (!productId) {
          productId = await vm.addProduct();
          if (!productId) return;
        }

        // Product name for the OG share card — falls back to the same
        // placeholder we use in saveProduct below so the card isn't blank.
        const ogProductName = productName.trim() || "Custom T-Shirt";

        // Phase 1: upload the print-ready + full mockup blobs, compute
        // Thumbhash, generate preset variant blobs (card + hero), AND render
        // the branded OG share card — all in parallel. All of this is either
        // local CPU or network, and they don't conflict.
        const [
          designImageUrl,
          designImageUrlBack,
          mockupImageUrlFront,
          mockupImageUrlBack,
          thumbhash,
          presetVariants,
          ogBlob,
        ] = await Promise.all([
          vm.uploadDesignAsset(payload.frontPrintArea),
          payload.backPrintArea ? vm.uploadDesignAsset(payload.backPrintArea) : Promise.resolve(null),
          vm.uploadDesignAsset(payload.frontMockup),
          payload.backMockup ? vm.uploadDesignAsset(payload.backMockup) : Promise.resolve(null),
          computeThumbhashFromBlob(payload.frontMockup),
          generateMockupPresetVariants(payload.frontMockup),
          generateProductOgImage(payload.frontMockup, ogProductName),
        ]);

        if (!designImageUrl || !mockupImageUrlFront) {
          return; // Upload failed
        }

        // Phase 2: upload the preset variants + OG card (all optional —
        // storefront / PDP / social fall through to mockupImageUrlFront when
        // any of these are null).
        const [mockupCardUrlFront, mockupHeroUrlFront, ogImageUrl] = await Promise.all([
          presetVariants.card ? vm.uploadDesignAsset(presetVariants.card) : Promise.resolve(null),
          presetVariants.hero ? vm.uploadDesignAsset(presetVariants.hero) : Promise.resolve(null),
          ogBlob ? vm.uploadDesignAsset(ogBlob) : Promise.resolve(null),
        ]);

        await vm.saveProduct({
          id: productId,
          name: productName.trim() || "Custom T-Shirt",
          description: productDescription.trim(),
          basePrice: activeBasePrice,
          markup: designMarkup,
          designText,
          designImageUrl,
          designImageUrlBack: designImageUrlBack ?? null,
          designJson,
          designJsonBack,
          mockupImageUrlFront,
          mockupImageUrlBack: mockupImageUrlBack ?? null,
          mockupCardUrlFront,
          mockupHeroUrlFront,
          ogImageUrl,
          thumbhash,
          tshirtColor,
          sellableColors,
          previewColor,
          availableSizes,
          templateId: selectedTemplate?.id ?? null,
          status: listingStatus,
          tags: listingTags.split(",").map((t) => t.trim()).filter(Boolean),
          collectionIds: listingCollections,
          partnerId: selectedPartnerId,
          partnerTemplateId: selectedPartnerTemplateId,
        });

        // Clear auto-save on successful save
        try { localStorage.removeItem(AUTO_SAVE_KEY); } catch { /* ignore */ }
        // Show success with sample option instead of immediate redirect
        setSaveSuccess(true);
      } catch (err) {
        console.error("confirmListing failed:", err);
        setSaveError(err instanceof Error ? err.message : "Failed to save your design. Please try again.");
      } finally {
        setSaving(false);
        pendingPayload.current = null;
      }
    },
    [vm, designMarkup, navigate, resolvedEditId, activeBasePrice, productName, productDescription, listingStatus, selectedTemplate, listingTags, listingCollections, selectedPartnerId, selectedPartnerTemplateId],
  );

  // Profit calculations for listing dialog
  const salePrice = activeBasePrice + designMarkup;
  // Platform fee is on markup only (matches checkout API logic)
  const platformFee = designMarkup * (pricingSettings.platformFeePercent / 100);
  const profitPerSale = designMarkup * (1 - pricingSettings.platformFeePercent / 100);
  const profitMargin = salePrice > 0 ? ((profitPerSale / salePrice) * 100).toFixed(1) : "0.0";

  /* ---- Supplier picker UI ----------------------------------------- */
  if (showSupplierPicker && !editProduct) {
    return (
      <div style={{ padding: "2rem", maxWidth: 1100, margin: "0 auto" }}>
        <SupplierPicker
          onSelect={async (partnerTemplateId, partnerId, basePrice, shippingPrice, sellerFeePct) => {
            setSelectedPartnerId(partnerId);
            setSelectedPartnerTemplateId(partnerTemplateId);
            setPartnerShippingPrice(shippingPrice);
            setPartnerSellerFeePct(sellerFeePct);
            setPricingSettings((prev) => ({ ...prev, basePrice, shippingFlat: shippingPrice, platformFeePercent: sellerFeePct }));

            // Fetch the full partner template data (views, safezones, colors, sizes)
            try {
              const res = await fetch(`${API}/seller/marketplace/partner-template/${partnerTemplateId}`, { credentials: "include" });
              if (res.ok) {
                const data = await res.json();
                const pt = data.partnerTemplate;
                // Build a ProductTemplate-compatible object for the design tool
                const fakeTemplate: ProductTemplate = {
                  id: pt.baseTemplateId || pt.id,
                  name: pt.name,
                  description: pt.description,
                  basePriceZar: data.pricing.basePrice,
                  views: data.views.map((v: { id: string; viewName: string; mockupUrl: string; safezoneJson: unknown }) => ({
                    id: v.id,
                    viewName: v.viewName,
                    mockupUrl: v.mockupUrl || "",
                    safezoneJson: v.safezoneJson ? JSON.stringify(v.safezoneJson) : null,
                  })),
                  colors: data.colors.map((cl: { id: string; colorName: string; hexCode: string }) => ({
                    id: cl.id,
                    colorName: cl.colorName,
                    hexCode: cl.hexCode,
                  })),
                  sizes: data.sizes.map((s: { id: string; sizeCode: string; displayName: string }) => ({
                    id: s.id,
                    sizeCode: s.sizeCode,
                    displayName: s.displayName,
                  })),
                };
                setSelectedTemplate(fakeTemplate);
              }
            } catch (err) {
              console.error("Failed to load partner template:", err);
            }

            setShowSupplierPicker(false);
          }}
          onClose={() => navigate("/dashboard/products")}
        />
      </div>
    );
  }

  /* ---- Template picker UI (fallback for legacy flow) ---------------- */
  if (showTemplatePicker && !editProduct) {
    return (
      <div style={{ padding: "2rem", maxWidth: 960, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "2rem" }}>
          <div>
            <h1 style={{ margin: 0, fontSize: "1.8rem", fontWeight: 800, color: "#1e293b" }}>Choose a Product Type</h1>
            <p style={{ margin: "0.5rem 0 0", color: "#64748b", fontSize: "0.9rem" }}>Select a product template to start designing.</p>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "1.25rem" }}>
          {templates.map((t) => (
            <button key={t.id} type="button" onClick={() => handleSelectTemplate(t)}
              style={{
                display: "flex", flexDirection: "column", textAlign: "left",
                padding: "1.25rem", borderRadius: 16, border: "2px solid #e2e8f0",
                background: "#fff", cursor: "pointer", transition: "all 0.2s",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#7b2cbf"; e.currentTarget.style.boxShadow = "0 4px 20px rgba(123,44,191,0.12)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = "#e2e8f0"; e.currentTarget.style.boxShadow = "none"; }}
            >
              {/* Mockup preview — prefer per-color front mockup, fall back to view reference */}
              {(() => {
                const frontColorMockup = t.mockups?.find((m: { viewName?: string; mockupUrl?: string }) => m.viewName === "front");
                const imgUrl = frontColorMockup?.mockupUrl
                  ? `${API}${frontColorMockup.mockupUrl}`
                  : t.views[0]?.mockupUrl
                    ? (t.views[0].mockupUrl.startsWith("data:") ? t.views[0].mockupUrl : `${API}${t.views[0].mockupUrl}`)
                    : null;
                return imgUrl ? (
                  <div style={{ width: "100%", height: 180, borderRadius: 10, overflow: "hidden", marginBottom: 12, background: "#f8fafc", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <img src={imgUrl} alt={t.name} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
                  </div>
                ) : (
                  <div style={{ width: "100%", height: 180, borderRadius: 10, marginBottom: 12, background: "linear-gradient(135deg, #f1f5f9, #e2e8f0)", display: "flex", alignItems: "center", justifyContent: "center", color: "#94a3b8", fontSize: "2rem" }}>
                    T
                  </div>
                );
              })()}

              <h3 style={{ margin: "0 0 4px", fontSize: "1.05rem", fontWeight: 700, color: "#1e293b" }}>{t.name}</h3>
              {t.description && <p style={{ margin: "0 0 8px", fontSize: "0.8rem", color: "#64748b", lineHeight: 1.4 }}>{t.description}</p>}

              <div style={{ display: "flex", gap: 12, fontSize: "0.75rem", color: "#94a3b8", marginTop: "auto" }}>
                <span>{t.views.length} view{t.views.length !== 1 ? "s" : ""}</span>
                <span>{t.colors.length} color{t.colors.length !== 1 ? "s" : ""}</span>
                {t.sizes.length > 0 && <span>{t.sizes.length} size{t.sizes.length !== 1 ? "s" : ""}</span>}
                {t.basePriceZar && <span>R{t.basePriceZar}</span>}
              </div>

              {/* Color swatches */}
              {t.colors.length > 0 && (
                <div style={{ display: "flex", gap: 4, marginTop: 8, flexWrap: "wrap" }}>
                  {t.colors.slice(0, 8).map((c) => (
                    <div key={c.id} title={c.colorName}
                      style={{ width: 18, height: 18, borderRadius: "50%", background: c.hexCode, border: "1px solid rgba(0,0,0,0.1)" }} />
                  ))}
                  {t.colors.length > 8 && <span style={{ fontSize: "0.7rem", color: "#94a3b8", alignSelf: "center" }}>+{t.colors.length - 8}</span>}
                </div>
              )}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div style={{
      position: "relative",
      width: "100%",
      margin: 0,
      padding: 0,
      height: "100%",
      maxHeight: "100%",
      overflow: "hidden",
      background: "#edeff1",
    }}>
      {/* Auto-save restore prompt */}
      {showRestorePrompt && (
        <div style={{
          position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)", zIndex: 200,
          background: "rgba(255,255,255,0.95)", backdropFilter: "blur(8px)",
          padding: "12px 20px", borderRadius: 12, fontSize: "0.85rem",
          boxShadow: "0 8px 32px rgba(0,0,0,0.15)", border: "1px solid #e2e8f0",
          display: "flex", alignItems: "center", gap: 12,
        }}>
          <span style={{ fontWeight: 600, color: "#1e293b" }}>Unsaved work found. Restore?</span>
          <button type="button" onClick={handleRestoreAutoSave}
            style={{ padding: "4px 12px", borderRadius: 8, border: "none", background: "#7b2cbf", color: "#fff", fontWeight: 600, fontSize: "0.8rem", cursor: "pointer" }}>
            Restore
          </button>
          <button type="button" onClick={handleDismissAutoSave}
            style={{ padding: "4px 12px", borderRadius: 8, border: "1px solid #e2e8f0", background: "#fff", color: "#64748b", fontWeight: 600, fontSize: "0.8rem", cursor: "pointer" }}>
            Discard
          </button>
        </div>
      )}

      {/* Auto-save status indicator */}
      {autoSaveStatus && !showRestorePrompt && (
        <div style={{
          position: "absolute", top: 12, left: 16, zIndex: 50,
          background: autoSaveStatus === "saved" ? "rgba(16,185,129,0.9)" : autoSaveStatus === "restored" ? "rgba(59,130,246,0.9)" : "rgba(100,116,139,0.7)",
          color: "#fff", padding: "3px 10px", borderRadius: 6, fontSize: "0.7rem", fontWeight: 600,
          backdropFilter: "blur(8px)", transition: "opacity 0.3s",
        }}>
          {autoSaveStatus === "saved" ? "Auto-saved" : autoSaveStatus === "restored" ? "Restored" : "Unsaved changes"}
        </div>
      )}

      {/* Template badge */}
      {selectedTemplate && (
        <div style={{
          position: "absolute", top: 12, right: 16, zIndex: 50,
          background: "rgba(123,44,191,0.9)", color: "#fff",
          padding: "4px 12px", borderRadius: 8, fontSize: "0.75rem", fontWeight: 600,
          backdropFilter: "blur(8px)",
        }}>
          {selectedTemplate.name}
        </div>
      )}

      {/* Edit mode header */}
      {editProduct && (
        <div style={{
          position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)", zIndex: 50,
          background: "rgba(59,130,246,0.9)", color: "#fff",
          padding: "4px 14px", borderRadius: 8, fontSize: "0.75rem", fontWeight: 600,
          backdropFilter: "blur(8px)",
        }}>
          Editing: {editProduct.name}
        </div>
      )}

      {(vm.errorMessage || saveError) && (
        <div style={{
          position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)",
          background: "rgba(239,68,68,0.95)", color: "#fff",
          padding: "8px 20px", borderRadius: 12, fontSize: "0.85rem",
          fontWeight: 600, zIndex: 100, backdropFilter: "blur(8px)",
          boxShadow: "0 4px 16px rgba(239,68,68,0.3)",
        }}>
          {vm.errorMessage || saveError}
        </div>
      )}

      {!templatesLoaded ? (
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "calc(100vh - 64px)" }}>
          <div className="spinner" />
        </div>
      ) : (
      <Suspense
        fallback={
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "calc(100vh - 64px)" }}>
            <div className="spinner" />
          </div>
        }
      >
        <LazyDesignTool
          basePrice={activeBasePrice}
          shippingFlat={pricingSettings.shippingFlat}
          platformFeePercent={pricingSettings.platformFeePercent}
          onFullExport={handleFullExport}
          onMarkupChange={setDesignMarkup}
          initialState={initialState}
          onBack={() => navigate("/dashboard/products")}
          editMode={!!editProduct}
          availableColors={templateColors}
          safezones={templateSafezones}
          mockupImages={templateMockupImages}
          storeUrl={storeSlug ? `${window.location.origin}/store/${storeSlug}` : null}
        />
      </Suspense>
      )}

      {/* Dev-mode design-tool diagnostics HUD (auto-hides in production). */}
      <Suspense fallback={null}>
        <LazyDesignToolDiagnostics />
      </Suspense>

      {/* ---- Enhanced Listing dialog --------------------------------- */}
      {/* Save success with sample option */}
      {saveSuccess && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
          <div style={{ background: "#fff", borderRadius: 20, padding: "32px 28px", maxWidth: 420, width: "90%", textAlign: "center" }}>
            <div style={{ fontSize: "3rem", marginBottom: 12 }}>&#10003;</div>
            <h2 style={{ margin: "0 0 8px", fontSize: "1.3rem", fontWeight: 800, color: "#111827" }}>Product Saved!</h2>
            <p style={{ color: "#6b7280", fontSize: "0.88rem", marginBottom: 24 }}>
              Your design has been saved and is ready to sell.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button type="button" onClick={() => navigate("/dashboard/products")}
                style={{ width: "100%", padding: "12px", borderRadius: 10, border: "none", background: "linear-gradient(135deg, #7c3aed, #6366f1)", color: "#fff", fontWeight: 700, fontSize: "0.9rem", cursor: "pointer" }}>
                View My Products
              </button>
              <button type="button" onClick={() => {
                // Add to sample cart and go to products page
                try {
                  const product = vm.products.find((p) => p.id === resolvedEditId);
                  if (product) {
                    const key = "zomieks_sample_cart";
                    const existing = JSON.parse(localStorage.getItem(key) || "[]");
                    const item = { productId: product.id, productName: product.name, basePrice: product.basePrice, size: "M", color: product.tshirtColor || "#FFFFFF", imageUrl: product.mockupImageUrlFront || product.designImageUrl || "" };
                    if (!existing.find((i: Record<string, string>) => i.productId === item.productId && i.size === item.size && i.color === item.color)) {
                      existing.push(item);
                      localStorage.setItem(key, JSON.stringify(existing));
                    }
                  }
                } catch { /* ignore */ }
                setSaveSuccess(false);
                navigate("/dashboard/products");
              }}
                style={{ width: "100%", padding: "12px", borderRadius: 10, border: "2px solid #7c3aed", background: "#fff", color: "#7c3aed", fontWeight: 700, fontSize: "0.9rem", cursor: "pointer" }}>
                Add Sample to Cart
              </button>
              {/* Social share buttons */}
              {storeSlug && (
                <div style={{ marginTop: 8 }}>
                  <p style={{ fontSize: "0.75rem", color: "#9ca3af", marginBottom: 8 }}>Share your product:</p>
                  <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                    {(() => {
                      const productUrl = `${window.location.origin}/store/${storeSlug}/product/${resolvedEditId || ""}`;
                      const text = encodeURIComponent(`Check out my new design on Zomieks! ${productUrl}`);
                      return (
                        <>
                          <a href={`https://wa.me/?text=${text}`} target="_blank" rel="noopener noreferrer"
                            style={{ padding: "6px 14px", borderRadius: 8, background: "#25D366", color: "#fff", fontWeight: 600, fontSize: "0.78rem", textDecoration: "none" }}>
                            WhatsApp
                          </a>
                          <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(productUrl)}`} target="_blank" rel="noopener noreferrer"
                            style={{ padding: "6px 14px", borderRadius: 8, background: "#1877F2", color: "#fff", fontWeight: 600, fontSize: "0.78rem", textDecoration: "none" }}>
                            Facebook
                          </a>
                          <a href={`https://twitter.com/intent/tweet?text=${text}`} target="_blank" rel="noopener noreferrer"
                            style={{ padding: "6px 14px", borderRadius: 8, background: "#1DA1F2", color: "#fff", fontWeight: 600, fontSize: "0.78rem", textDecoration: "none" }}>
                            Twitter
                          </a>
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}
              <button type="button" onClick={() => setSaveSuccess(false)}
                style={{ background: "none", border: "none", color: "#9ca3af", fontSize: "0.82rem", cursor: "pointer", marginTop: 4 }}>
                Continue Editing
              </button>
            </div>
          </div>
        </div>
      )}

      {showListingDialog && (
        <div
          style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)",
            display: "flex", alignItems: "center", justifyContent: "center",
            zIndex: 300, backdropFilter: "blur(4px)",
          }}
          onClick={() => setShowListingDialog(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fff", borderRadius: 20, padding: "2rem 2.25rem",
              width: "100%", maxWidth: 480, maxHeight: "90vh", overflowY: "auto",
              boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
            }}
          >
            <h2 style={{ margin: "0 0 1.25rem", fontSize: "1.35rem", fontWeight: 800, color: "#1e293b" }}>
              {editProduct ? "Update Listing" : "List Your Product"}
            </h2>

            {/* Product name */}
            <label style={{ display: "block", marginBottom: "0.75rem" }}>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Product Name
              </span>
              <input
                type="text" value={productName} onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g. Bold Statement Tee" maxLength={120} autoFocus
                style={{
                  display: "block", width: "100%", marginTop: 6, padding: "10px 14px",
                  border: "2px solid #e2e8f0", borderRadius: 12, fontSize: "1rem",
                  outline: "none", transition: "border-color 0.2s",
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = "#7b2cbf"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "#e2e8f0"; }}
              />
            </label>

            {/* Product description */}
            <label style={{ display: "block", marginBottom: "0.75rem" }}>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Description <span style={{ fontWeight: 400, textTransform: "none" }}>(optional)</span>
              </span>
              <textarea
                value={productDescription} onChange={(e) => setProductDescription(e.target.value)}
                placeholder="Describe your design..."
                maxLength={500} rows={3}
                style={{
                  display: "block", width: "100%", marginTop: 6, padding: "10px 14px",
                  border: "2px solid #e2e8f0", borderRadius: 12, fontSize: "0.9rem",
                  outline: "none", transition: "border-color 0.2s", resize: "vertical", fontFamily: "inherit",
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = "#7b2cbf"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "#e2e8f0"; }}
              />
              <span style={{ fontSize: "0.7rem", color: "#94a3b8" }}>{productDescription.length}/500</span>
            </label>

            {/* Tags input */}
            <label style={{ display: "block", marginBottom: "0.75rem" }}>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Tags <span style={{ fontWeight: 400, textTransform: "none" }}>(comma-separated)</span>
              </span>
              <input
                type="text" value={listingTags} onChange={(e) => setListingTags(e.target.value)}
                placeholder="streetwear, vintage, summer"
                style={{
                  display: "block", width: "100%", marginTop: 6, padding: "10px 14px",
                  border: "2px solid #e2e8f0", borderRadius: 12, fontSize: "0.9rem",
                  outline: "none", transition: "border-color 0.2s",
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = "#7b2cbf"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "#e2e8f0"; }}
              />
            </label>

            {/* Collection picker */}
            {availableCollections.length > 0 && (
              <div style={{ marginBottom: "0.75rem" }}>
                <span style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 6 }}>
                  Collections
                </span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {availableCollections.map((col) => {
                    const selected = listingCollections.includes(col.id);
                    return (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() =>
                          setListingCollections((prev) =>
                            selected ? prev.filter((id) => id !== col.id) : [...prev, col.id]
                          )
                        }
                        style={{
                          padding: "6px 14px", borderRadius: 20, fontSize: "0.82rem", fontWeight: 600,
                          cursor: "pointer", transition: "all 0.2s",
                          border: selected ? "2px solid #7b2cbf" : "2px solid #e2e8f0",
                          background: selected ? "rgba(123,44,191,0.08)" : "#fff",
                          color: selected ? "#7b2cbf" : "#64748b",
                        }}
                      >
                        {col.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Markup editor — sellers pick how much to add on top of the
                base print cost. ProfitDisplay below recalculates live as
                they change this. Quick-pick chips cover the most common
                price points; the input allows any positive amount. */}
            <div style={{ marginBottom: "0.75rem" }}>
              <div style={{
                display: "flex", justifyContent: "space-between", alignItems: "baseline",
                marginBottom: 8,
              }}>
                <span style={{
                  fontSize: "0.8rem", fontWeight: 700, color: "#475569",
                  textTransform: "uppercase", letterSpacing: "0.04em",
                }}>
                  Your Markup
                </span>
                <span style={{ fontSize: "0.72rem", color: "#94a3b8" }}>
                  This is your profit per sale, before platform fee.
                </span>
              </div>

              <div style={{ display: "flex", alignItems: "stretch", gap: 8, marginBottom: 10 }}>
                <button
                  type="button"
                  aria-label="Decrease markup"
                  onClick={() => setDesignMarkup((m) => Math.max(0, m - 10))}
                  style={{
                    width: 40, borderRadius: 10,
                    border: "2px solid #e2e8f0", background: "#fff",
                    color: "#475569", fontSize: "1.1rem", fontWeight: 700,
                    cursor: "pointer",
                  }}
                >–</button>
                <div style={{
                  flex: 1, position: "relative",
                  display: "flex", alignItems: "center",
                }}>
                  <span style={{
                    position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)",
                    color: "#64748b", fontWeight: 600, fontSize: "1rem", pointerEvents: "none",
                  }}>R</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={10}
                    value={designMarkup}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      setDesignMarkup(Number.isFinite(n) && n >= 0 ? n : 0);
                    }}
                    style={{
                      width: "100%", padding: "12px 14px 12px 32px",
                      borderRadius: 10, border: "2px solid #e2e8f0",
                      fontSize: "1rem", fontWeight: 700, color: "#1e293b",
                      outline: "none", background: "#fff",
                    }}
                  />
                </div>
                <button
                  type="button"
                  aria-label="Increase markup"
                  onClick={() => setDesignMarkup((m) => m + 10)}
                  style={{
                    width: 40, borderRadius: 10,
                    border: "2px solid #e2e8f0", background: "#fff",
                    color: "#475569", fontSize: "1.1rem", fontWeight: 700,
                    cursor: "pointer",
                  }}
                >+</button>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
                {[40, 60, 80, 100, 150, 200].map((v) => {
                  const selected = designMarkup === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setDesignMarkup(v)}
                      style={{
                        padding: "5px 11px", borderRadius: 16, fontSize: "0.78rem", fontWeight: 600,
                        cursor: "pointer", transition: "all 0.15s",
                        border: selected ? "2px solid #7b2cbf" : "2px solid #e2e8f0",
                        background: selected ? "rgba(123,44,191,0.08)" : "#fff",
                        color: selected ? "#7b2cbf" : "#64748b",
                      }}
                    >
                      R{v}
                    </button>
                  );
                })}
              </div>

              {/* Profit calculator — shared ProfitDisplay keeps the
                  listing dialog's breakdown identical to the design tool
                  and onboarding wizard. Margin % stays as a small extra
                  line below since it's specific to this publish flow. */}
              <ProfitDisplay
                basePrice={activeBasePrice}
                markup={designMarkup}
                platformFeePercent={pricingSettings.platformFeePercent}
              />
              <div style={{
                display: "flex", justifyContent: "space-between",
                fontSize: "0.75rem", color: "#64748b",
                padding: "6px 16px 0",
              }}>
                <span>Margin</span>
                <span style={{ fontWeight: 600, color: "#475569" }}>{profitMargin}%</span>
              </div>
            </div>

            {/* Store info */}
            {storeSlug && (
              <div style={{
                background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12,
                padding: "10px 14px", marginBottom: "0.75rem",
                display: "flex", alignItems: "center", gap: 10, fontSize: "0.85rem",
              }}>
                <span>Listed on <strong>/store/{storeSlug}</strong></span>
              </div>
            )}

            {/* Status toggle */}
            <div style={{ marginBottom: "1.25rem" }}>
              <span style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 8 }}>
                Listing Status
              </span>
              <div style={{ display: "flex", gap: 8 }}>
                {(["draft", "published"] as const).map((s) => (
                  <button key={s} type="button" onClick={() => setListingStatus(s)}
                    style={{
                      flex: 1, padding: "10px 0", borderRadius: 12,
                      border: listingStatus === s ? "2px solid #7b2cbf" : "2px solid #e2e8f0",
                      background: listingStatus === s ? "rgba(123,44,191,0.06)" : "#fff",
                      color: listingStatus === s ? "#7b2cbf" : "#64748b",
                      fontWeight: 700, fontSize: "0.9rem", cursor: "pointer", transition: "all 0.2s",
                    }}
                  >
                    {s === "draft" ? "Save as Draft" : "Publish Now"}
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
              <button type="button" onClick={() => setShowListingDialog(false)}
                style={{
                  flex: 1, padding: "12px 0", borderRadius: 12,
                  border: "2px solid #e2e8f0", background: "#fff", color: "#64748b",
                  fontWeight: 700, fontSize: "0.9rem", cursor: "pointer",
                }}>
                Cancel
              </button>
              <button type="button" onClick={confirmListing} disabled={!productName.trim()}
                style={{
                  flex: 2, padding: "12px 0", borderRadius: 12, border: "none",
                  background: !productName.trim() ? "#cbd5e1" : "linear-gradient(135deg, #7b2cbf, #5a189a)",
                  color: "#fff", fontWeight: 700, fontSize: "0.95rem",
                  cursor: !productName.trim() ? "not-allowed" : "pointer",
                  boxShadow: productName.trim() ? "0 4px 16px rgba(123,44,191,0.3)" : "none",
                  transition: "all 0.2s",
                }}>
                {editProduct ? "Update Product" : listingStatus === "published" ? "Publish Product" : "Save Product"}
              </button>
            </div>

            {/* Sell on Design Hub */}
            {!editProduct && (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "0.75rem 0" }}>
                  <div style={{ flex: 1, height: 1, background: "#e2e8f0" }} />
                  <span style={{ fontSize: "0.72rem", color: "#94a3b8", fontWeight: 600 }}>OR</span>
                  <div style={{ flex: 1, height: 1, background: "#e2e8f0" }} />
                </div>
                <button type="button" onClick={() => { setShowListingDialog(false); setHubName(productName); setHubDescription(productDescription); setShowDesignHubDialog(true); }}
                  style={{
                    width: "100%", padding: "12px 0", borderRadius: 12,
                    border: "2px solid #f59e0b", background: "rgba(245,158,11,0.06)",
                    color: "#b45309", fontWeight: 700, fontSize: "0.9rem",
                    cursor: "pointer", transition: "all 0.2s",
                  }}>
                  Sell on Design Hub
                </button>
                <p style={{ fontSize: "0.72rem", color: "#94a3b8", margin: "6px 0 0", textAlign: "center" }}>
                  List this design for other sellers to purchase. You earn 85% of each sale.
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* ---- Design Hub listing dialog -------------------------------- */}
      {showDesignHubDialog && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 300, backdropFilter: "blur(4px)" }}
          onClick={() => setShowDesignHubDialog(false)}>
          <div onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 20, padding: "2rem 2.25rem", width: "100%", maxWidth: 440, maxHeight: "90vh", overflowY: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.18)" }}>
            <h2 style={{ margin: "0 0 0.5rem", fontSize: "1.3rem", fontWeight: 800, color: "#1e293b" }}>Sell on Design Hub</h2>
            <p style={{ fontSize: "0.82rem", color: "#64748b", margin: "0 0 1.25rem" }}>Other sellers can purchase and use this design. You earn 85% of each sale.</p>

            <label style={{ display: "block", marginBottom: "0.75rem" }}>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>Design Name</span>
              <input type="text" value={hubName} onChange={(e) => setHubName(e.target.value)} placeholder="e.g. Bold Vintage Badge" maxLength={120}
                style={{ display: "block", width: "100%", marginTop: 6, padding: "10px 14px", border: "2px solid #e2e8f0", borderRadius: 12, fontSize: "1rem", outline: "none" }} />
            </label>

            <label style={{ display: "block", marginBottom: "0.75rem" }}>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>Description</span>
              <textarea value={hubDescription} onChange={(e) => setHubDescription(e.target.value)} placeholder="Describe your design..." maxLength={500} rows={3}
                style={{ display: "block", width: "100%", marginTop: 6, padding: "10px 14px", border: "2px solid #e2e8f0", borderRadius: 12, fontSize: "0.9rem", outline: "none", resize: "vertical", fontFamily: "inherit" }} />
            </label>

            <label style={{ display: "block", marginBottom: "0.75rem" }}>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>Category</span>
              <select value={hubCategory} onChange={(e) => setHubCategory(e.target.value)}
                style={{ display: "block", width: "100%", marginTop: 6, padding: "10px 14px", border: "2px solid #e2e8f0", borderRadius: 12, fontSize: "0.9rem", background: "#fff" }}>
                {["general", "vintage", "minimalist", "typography", "graphic", "retro", "sports", "streetwear", "nature", "motivational"].map((c) => (
                  <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>
                ))}
              </select>
            </label>

            <label style={{ display: "block", marginBottom: "1.25rem" }}>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>Price (ZAR)</span>
              <input type="number" value={hubPrice} onChange={(e) => setHubPrice(e.target.value)} placeholder="e.g. 50" min={0} max={10000} step={1}
                style={{ display: "block", width: "100%", marginTop: 6, padding: "10px 14px", border: "2px solid #e2e8f0", borderRadius: 12, fontSize: "1rem", outline: "none" }} />
              <span style={{ fontSize: "0.72rem", color: "#94a3b8" }}>
                {Number(hubPrice) > 0 ? `You earn R${(Number(hubPrice) * 0.85).toFixed(2)} per sale (85%)` : "Set to 0 for a free design"}
              </span>
            </label>

            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" onClick={() => setShowDesignHubDialog(false)}
                style={{ flex: 1, padding: "12px 0", borderRadius: 12, border: "2px solid #e2e8f0", background: "#fff", color: "#64748b", fontWeight: 700, fontSize: "0.9rem", cursor: "pointer" }}>
                Cancel
              </button>
              <button type="button" disabled={!hubName.trim() || hubSubmitting}
                onClick={async () => {
                  const payload = pendingPayload.current;
                  if (!payload) {
                    alert("Design export data is missing. Please close this dialog, click 'Finish Design' again, then try listing.");
                    return;
                  }
                  setHubSubmitting(true);
                  try {
                    const { state } = payload;
                    const mockupBlob = payload.frontMockup;
                    if (!mockupBlob) throw new Error("Front mockup image is missing. Please re-export your design.");
                    const mockupUrl = await vm.uploadDesignAsset(mockupBlob);
                    if (!mockupUrl) throw new Error("Failed to upload design preview image. Please check your connection and try again.");
                    let mockupUrlBack: string | null = null;
                    if (payload.backMockup) mockupUrlBack = await vm.uploadDesignAsset(payload.backMockup);

                    const designData = JSON.stringify({
                      objects: state.objects ?? [],
                      objects_back: state.objects_back ?? [],
                      tshirtColor: state.tshirtColor,
                      sellableColors: state.sellableColors,
                      previewColor: state.previewColor,
                    });

                    const res = await authFetch(`${API}/seller/marketplace/list`, {
                      method: "POST",
                      body: JSON.stringify({
                        name: hubName.trim(),
                        description: hubDescription.trim(),
                        category: hubCategory,
                        designData,
                        previewImageUrl: mockupUrl,
                        previewImageUrlBack: mockupUrlBack,
                        price: Math.round(Number(hubPrice || 0) * 100),
                      }),
                    });
                    const data = (await res.json()) as { id?: string; error?: string };
                    if (!res.ok) throw new Error(data.error || "Failed to list");

                    try { localStorage.removeItem(AUTO_SAVE_KEY); } catch { /* ignore */ }
                    setShowDesignHubDialog(false);
                    navigate("/dashboard/products");
                  } catch (err) {
                    alert(err instanceof Error ? err.message : "Failed to list on Design Hub");
                  } finally {
                    setHubSubmitting(false);
                  }
                }}
                style={{
                  flex: 2, padding: "12px 0", borderRadius: 12, border: "none",
                  background: !hubName.trim() || hubSubmitting ? "#cbd5e1" : "linear-gradient(135deg, #f59e0b, #d97706)",
                  color: "#fff", fontWeight: 700, fontSize: "0.95rem",
                  cursor: !hubName.trim() || hubSubmitting ? "not-allowed" : "pointer",
                  boxShadow: hubName.trim() && !hubSubmitting ? "0 4px 16px rgba(245,158,11,0.3)" : "none",
                }}>
                {hubSubmitting ? "Listing..." : "List on Design Hub"}
              </button>
            </div>
          </div>
        </div>
      )}

      {saving && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(255,255,255,0.7)",
          display: "flex", alignItems: "center", justifyContent: "center",
          zIndex: 200, backdropFilter: "blur(4px)",
        }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.75rem" }}>
            <div className="spinner" />
            <span style={{ fontWeight: 700, fontSize: "1rem" }}>Saving product...</span>
          </div>
        </div>
      )}
    </div>
  );
}
