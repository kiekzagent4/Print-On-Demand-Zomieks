import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "../../context/AuthContext";
import { useDashboard } from "../../context/DashboardContext";
import { API_BASE, authFetch } from "../../lib/api";

import { Sidebar } from "./website-builder/Sidebar";
import { PreviewFrame } from "./website-builder/PreviewFrame";
import { ViewportBar } from "./website-builder/ViewportBar";
import { PurchaseModal } from "./website-builder/PurchaseModal";
import type { ThemeData, SectionSettings, PaidThemeConfig, ActivePanel, ViewportSize } from "./website-builder/types";
import { DEFAULT_SECTIONS, TEMPLATES } from "./website-builder/constants";
import {
  useDebouncedCallback,
  useUndoRedo,
  useFileUpload,
  useLoadWebsiteData,
  useSave,
  useThemeMarketplace,
} from "./website-builder/hooks";

export function WebsiteBuilderPage() {
  const { user } = useAuth();
  const { planCode: rawPlanCode, subscriptionStatus } = useDashboard();
  const planCode = rawPlanCode === "pro" && subscriptionStatus === "expired" ? "free" : rawPlanCode;

  /* ---- Mobile warning ---- */
  const [mobileWarningDismissed, setMobileWarningDismissed] = useState(false);
  const isMobileInit = typeof window !== "undefined" && window.innerWidth <= 768;

  /* ---- Core state ---- */
  const [theme, setTheme] = useState<ThemeData>({
    storeName: "",
    storeSlug: null,
    logoUrl: null,
    primaryColor: "#6366f1",
    secondaryColor: "#8b5cf6",
    fontFamily: "Inter",
    templateId: "starter",
    gradientEnabled: true,
    backgroundPattern: "none",
    heroSubtitle: "",
    heroCtaText: "Shop Now",
    productsTitle: "Our Products",
    faviconUrl: null,
    seoDescription: "",
    ogImageUrl: null,
    menuStyle: "default",
    footerStyle: "classic",
    footerTagline: "",
    cardStyle: "rounded",
    cardShadow: "medium",
    bannerOverlay: 0,
  });
  const [sections, setSections] = useState<SectionSettings>(DEFAULT_SECTIONS);
  const [activePanel, setActivePanel] = useState<ActivePanel>("template");
  const [viewport, setViewport] = useState<ViewportSize>("desktop");

  /* ---- Mobile detection ---- */
  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" && window.innerWidth <= 768);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(max-width: 768px)");
    const handler = (e: MediaQueryListEvent | MediaQueryList) => {
      setIsMobile(e.matches);
      if (!e.matches) setMobileSidebarOpen(false);
    };
    handler(mql);
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, []);

  /* ---- Upload state ---- */
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadingFavicon, setUploadingFavicon] = useState(false);
  const [uploadingOg, setUploadingOg] = useState(false);

  /* ---- Marketplace state ---- */
  const [purchasedThemes, setPurchasedThemes] = useState<Set<string>>(new Set());
  const [paidThemeConfig, setPaidThemeConfig] = useState<PaidThemeConfig>({});

  /* ---- Load data ---- */
  const { loading } = useLoadWebsiteData(setTheme, setSections, setPurchasedThemes, setPaidThemeConfig);

  /* ---- Save + auto-save ---- */
  /* ---- Marketplace needs a stable setSaveMessage ref to avoid infinite re-render loop ---- */
  const [previewingPaidThemeForSave, setPreviewingPaidThemeForSave] = useState<string | null>(null);

  const { saving, saveMessage, setSaveMessage: setSaveMessageDirect, autoSaveStatus, save } = useSave(
    theme, sections, paidThemeConfig,
    previewingPaidThemeForSave, loading,
  );

  const marketplace = useThemeMarketplace(
    theme, sections, setTheme, setSections,
    purchasedThemes, setPurchasedThemes,
    planCode, setSaveMessageDirect,
  );

  // Keep previewingPaidTheme in sync for useSave (avoids circular dependency)
  const currentPreviewingTheme = marketplace.previewingPaidTheme;
  useEffect(() => {
    setPreviewingPaidThemeForSave(currentPreviewingTheme);
  }, [currentPreviewingTheme]);

  /* ---- Load real seller products for preview ---- */
  const [previewProducts, setPreviewProducts] = useState<Array<{ id: string; name: string; price: number; imageUrl?: string | null; sellableColors?: string[]; isNew?: boolean }>>([]);
  useEffect(() => {
    authFetch(`${API_BASE}/products`)
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const products = (data.products || []).slice(0, 8).map((p: any) => ({
          id: p.id as string,
          name: p.name as string,
          price: (p.salePrice ?? p.basePrice ?? 0) as number,
          imageUrl: (p.mockupImageUrlFront || p.designImageUrl || null) as string | null,
          sellableColors: p.sellableColors,
          isNew: p.createdAt && Date.now() - new Date(p.createdAt).getTime() < 7 * 86400000,
        }));
        setPreviewProducts(products);
      })
      .catch((err) => { console.warn("Failed to load preview products", err); });
  }, []);

  /* ---- Undo / Redo ---- */
  const { historyIndex, historyLength, undo, redo } = useUndoRedo(theme, sections, setTheme, setSections, loading);

  /* ---- File uploads ---- */
  const { uploadFile } = useFileUpload();

  const handleFileUpload = useCallback(
    async (
      e: React.ChangeEvent<HTMLInputElement>,
      field: "logoUrl" | "faviconUrl" | "ogImageUrl",
      setUploading: (v: boolean) => void,
    ) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) { setSaveMessageDirect("File too large (max 5MB)"); return; }
      if (!file.type.startsWith("image/")) { setSaveMessageDirect("Only image files allowed"); return; }
      setUploading(true);
      const url = await uploadFile(file);
      if (url) setTheme((prev) => ({ ...prev, [field]: url }));
      setUploading(false);
    },
    [uploadFile, setSaveMessageDirect],
  );

  const handleBannerUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) { setSaveMessageDirect("File too large (max 5MB)"); return; }
      if (!file.type.startsWith("image/")) { setSaveMessageDirect("Only image files allowed"); return; }
      setUploadingBanner(true);
      const url = await uploadFile(file);
      if (url) setSections((prev) => ({ ...prev, banner: { ...prev.banner, imageUrl: url } }));
      setUploadingBanner(false);
    },
    [uploadFile, setSaveMessageDirect],
  );

  /* ---- Theme / section updaters ---- */
  const updateTheme = <K extends keyof ThemeData>(key: K, value: ThemeData[K]) =>
    setTheme((prev) => ({ ...prev, [key]: value }));

  const debouncedUpdateTheme = useDebouncedCallback(
    <K extends keyof ThemeData>(key: K, value: ThemeData[K]) => updateTheme(key, value),
    50,
  );

  const updateSection = <K extends keyof SectionSettings>(section: K, data: Partial<SectionSettings[K]>) =>
    setSections((prev) => ({ ...prev, [section]: { ...prev[section], ...data } }));

  const debouncedUpdateSection = useDebouncedCallback(
    <K extends keyof SectionSettings>(section: K, data: Partial<SectionSettings[K]>) => updateSection(section, data),
    50,
  );

  const applyPalette = (primary: string, secondary: string) => {
    setTheme((prev) => ({ ...prev, primaryColor: primary, secondaryColor: secondary }));
  };

  const savePaidThemeConfig = useCallback(async (config: PaidThemeConfig) => {
    setPaidThemeConfig(config);
    try {
      await authFetch(`${API_BASE}/seller/theme-config`, {
        method: "PUT",
        body: JSON.stringify(config),
      });
    } catch (err) {
      console.warn("Failed to save theme config", err);
      setSaveMessageDirect("Failed to save theme config");
    }
  }, []);

  /* ---- Mobile panel opener for website builder ---- */
  const handleMobileTab = useCallback((panel: ActivePanel) => {
    if (mobileSidebarOpen && activePanel === panel) {
      // Tapping the same tab closes the sidebar
      setMobileSidebarOpen(false);
    } else {
      setActivePanel(panel);
      setMobileSidebarOpen(true);
    }
  }, [mobileSidebarOpen, activePanel]);

  /* ---- Mobile swipe between settings tabs ---- */
  const activeTmpl = TEMPLATES.find((t) => t.id === theme.templateId);
  const hasPaidEffects = activeTmpl != null && !activeTmpl.isFree;
  const mobileTabs = useMemo<Array<{ id: ActivePanel; icon: string; label: string }>>(() => [
    { id: "template", icon: "🎨", label: "Theme" },
    { id: "colors", icon: "🎯", label: "Colors" },
    { id: "hero", icon: "🖼️", label: "Hero" },
    { id: "products", icon: "👕", label: "Products" },
    { id: "footer", icon: "📋", label: "Footer" },
    ...(hasPaidEffects ? [{ id: "effects" as ActivePanel, icon: "✨", label: "Effects" }] : []),
  ], [hasPaidEffects]);
  const mobileSwipeRef = useRef({ x: 0, y: 0 });

  const handleMobileSwipeStart = useCallback((e: React.TouchEvent) => {
    mobileSwipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, []);

  const handleMobileSwipeEnd = useCallback((e: React.TouchEvent) => {
    const dx = e.changedTouches[0].clientX - mobileSwipeRef.current.x;
    const dy = Math.abs(e.changedTouches[0].clientY - mobileSwipeRef.current.y);
    if (dy > 50 || Math.abs(dx) < 70) return;
    const idx = mobileTabs.findIndex((t) => t.id === activePanel);
    if (idx === -1) return;
    if (dx > 0 && idx > 0) setActivePanel(mobileTabs[idx - 1].id);
    else if (dx < 0 && idx < mobileTabs.length - 1) setActivePanel(mobileTabs[idx + 1].id);
  }, [activePanel, mobileTabs]);

  /* ---- Loading state ---- */
  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "4rem" }}>
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="website-builder">
      {/* Mobile warning popup */}
      {isMobileInit && !mobileWarningDismissed && (
        <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ background: "#fff", borderRadius: 16, padding: "28px 24px", maxWidth: 340, textAlign: "center", boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }}>
            <div style={{ fontSize: "2.5rem", marginBottom: 12 }}>💻</div>
            <h3 style={{ margin: "0 0 8px", fontSize: "1.1rem", fontWeight: 800, color: "#111827" }}>Use Desktop for Best Experience</h3>
            <p style={{ margin: "0 0 20px", fontSize: "0.85rem", color: "#6b7280", lineHeight: 1.5 }}>
              The website builder works best on desktop. Mobile may have limited functionality and some features might be buggy.
            </p>
            <button type="button" onClick={() => setMobileWarningDismissed(true)}
              style={{ width: "100%", padding: "12px", borderRadius: 10, border: "none", background: "linear-gradient(135deg, #7c3aed, #6366f1)", color: "#fff", fontWeight: 700, fontSize: "0.9rem", cursor: "pointer" }}>
              Continue Anyway
            </button>
          </div>
        </div>
      )}
      {/* ====== Mobile: draggable bottom sheet for settings ====== */}
      {isMobile && mobileSidebarOpen && (
        <>
          {/* Semi-transparent backdrop (tap to dismiss) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileSidebarOpen(false)}
            style={{
              position: "fixed", inset: 0,
              background: "rgba(0,0,0,0.2)", zIndex: 99,
            }}
          />
          {/* Bottom sheet with settings (60vh so preview stays visible) */}
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 300, mass: 0.8 }}
            onTouchStart={handleMobileSwipeStart}
            onTouchEnd={handleMobileSwipeEnd}
            style={{
              position: "fixed",
              bottom: 56, // above mobile tab bar
              left: 0,
              right: 0,
              maxHeight: "60vh",
              background: "#fff",
              borderRadius: "16px 16px 0 0",
              boxShadow: "0 -8px 32px rgba(0,0,0,0.12)",
              zIndex: 100,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            {/* Drag handle */}
            <div style={{ display: "flex", justifyContent: "center", padding: "10px 0 4px", flexShrink: 0 }}>
              <div style={{ width: 36, height: 5, borderRadius: 3, background: "rgba(0,0,0,0.15)" }} />
            </div>
            {/* Swipe indicator: tab name */}
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              padding: "0 16px 8px", flexShrink: 0,
            }}>
              {mobileTabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActivePanel(t.id)}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 12,
                    border: "none",
                    fontSize: "0.7rem",
                    fontWeight: activePanel === t.id ? 700 : 400,
                    background: activePanel === t.id ? "linear-gradient(135deg, #7c3aed, #a855f7)" : "rgba(0,0,0,0.04)",
                    color: activePanel === t.id ? "#fff" : "#64748b",
                    cursor: "pointer",
                    transition: "all 0.15s",
                    WebkitTapHighlightColor: "transparent",
                  }}
                >
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
            {/* Panel content */}
            <div style={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
              <Sidebar
                className="wb-sidebar--mobile-sheet"
                theme={theme}
                sections={sections}
                activePanel={activePanel}
                setActivePanel={setActivePanel}
                planCode={planCode}
                purchasedThemes={purchasedThemes}
                previewingPaidTheme={marketplace.previewingPaidTheme}
                saving={saving}
                saveMessage={saveMessage}
                paidThemeConfig={paidThemeConfig}
                uploadingLogo={uploadingLogo}
                setUploadingLogo={setUploadingLogo}
                uploadingBanner={uploadingBanner}
                uploadingOg={uploadingOg}
                setUploadingOg={setUploadingOg}
                uploadingFavicon={uploadingFavicon}
                setUploadingFavicon={setUploadingFavicon}
                updateTheme={updateTheme}
                debouncedUpdateTheme={debouncedUpdateTheme}
                updateSection={updateSection}
                debouncedUpdateSection={debouncedUpdateSection}
                setSections={setSections}
                applyTemplate={marketplace.applyTemplate}
                applyPalette={applyPalette}
                handleFileUpload={handleFileUpload}
                handleBannerUpload={handleBannerUpload}
                savePaidThemeConfig={savePaidThemeConfig}
                save={save}
              />
            </div>
          </motion.div>
        </>
      )}

      {/* ====== Desktop Sidebar (hidden on mobile) ====== */}
      {!isMobile && (
        <Sidebar
          theme={theme}
          sections={sections}
          activePanel={activePanel}
          setActivePanel={setActivePanel}
          planCode={planCode}
          purchasedThemes={purchasedThemes}
          previewingPaidTheme={marketplace.previewingPaidTheme}
          saving={saving}
          saveMessage={saveMessage}
          paidThemeConfig={paidThemeConfig}
          uploadingLogo={uploadingLogo}
          setUploadingLogo={setUploadingLogo}
          uploadingBanner={uploadingBanner}
          uploadingOg={uploadingOg}
          setUploadingOg={setUploadingOg}
          uploadingFavicon={uploadingFavicon}
          setUploadingFavicon={setUploadingFavicon}
          updateTheme={updateTheme}
          debouncedUpdateTheme={debouncedUpdateTheme}
          updateSection={updateSection}
          debouncedUpdateSection={debouncedUpdateSection}
          setSections={setSections}
          applyTemplate={marketplace.applyTemplate}
          applyPalette={applyPalette}
          handleFileUpload={handleFileUpload}
          handleBannerUpload={handleBannerUpload}
          savePaidThemeConfig={savePaidThemeConfig}
          save={save}
        />
      )}

      {/* ====== Live Preview ====== */}
      <div className="wb-preview">
        <ViewportBar
          theme={theme}
          viewport={viewport}
          setViewport={setViewport}
          autoSaveStatus={autoSaveStatus}
          historyIndex={historyIndex}
          historyLength={historyLength}
          undo={undo}
          redo={redo}
          previewingPaidTheme={marketplace.previewingPaidTheme}
          purchasing={marketplace.purchasing}
          cancelPreview={marketplace.cancelPreview}
          handlePurchaseTheme={marketplace.handlePurchaseTheme}
        />

        <PreviewFrame
          theme={theme}
          sections={sections}
          viewport={viewport}
          planCode={planCode}
          paidThemeConfig={paidThemeConfig}
          sellerProducts={previewProducts}
        />
      </div>

      {/* Purchase Modal */}
      <AnimatePresence>
        <PurchaseModal
          showPurchaseModal={marketplace.showPurchaseModal}
          purchasing={marketplace.purchasing}
          planCode={planCode}
          setShowPurchaseModal={marketplace.setShowPurchaseModal}
          handlePurchaseTheme={marketplace.handlePurchaseTheme}
        />
      </AnimatePresence>

      {/* ====== Mobile Bottom Tab Bar — native-feel ====== */}
      {isMobile && (
        <div className="wb-mobile-tabs">
          {mobileTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`wb-mobile-tab${mobileSidebarOpen && activePanel === tab.id ? " wb-mobile-tab--active" : ""}`}
              onClick={() => handleMobileTab(tab.id)}
              style={{ WebkitTapHighlightColor: "transparent" }}
            >
              <motion.div
                animate={{
                  scale: mobileSidebarOpen && activePanel === tab.id ? 1 : 0.9,
                  backgroundColor: mobileSidebarOpen && activePanel === tab.id
                    ? "rgba(124, 58, 237, 0.12)" : "transparent",
                }}
                transition={{ type: "spring", stiffness: 400, damping: 20 }}
                style={{
                  display: "flex", alignItems: "center", justifyContent: "center",
                  width: 36, height: 28, borderRadius: 14,
                }}
              >
                <span className="wb-mobile-tab__icon">{tab.icon}</span>
              </motion.div>
              <span>{tab.label}</span>
            </button>
          ))}
          {/* SEO + Save grouped as "More" */}
          <button
            type="button"
            className={`wb-mobile-tab${mobileSidebarOpen && activePanel === "seo" ? " wb-mobile-tab--active" : ""}`}
            onClick={() => handleMobileTab("seo" as ActivePanel)}
            style={{ WebkitTapHighlightColor: "transparent" }}
          >
            <span className="wb-mobile-tab__icon">🔍</span>
            <span>SEO</span>
          </button>
          <button
            type="button"
            className="wb-mobile-tab wb-mobile-tab--save"
            onClick={save}
            disabled={saving}
            style={{ WebkitTapHighlightColor: "transparent", ...(saving ? { opacity: 0.5 } : {}) }}
          >
            <span className="wb-mobile-tab__icon">{saving ? "⏳" : "💾"}</span>
            <span>{saving ? "..." : "Save"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
