import { useState, useCallback, useRef, useEffect } from "react";
import { AnimatePresence } from "framer-motion";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { useDashboard } from "../../context/DashboardContext";
import { API_BASE } from "../../lib/api";

import { Sidebar } from "./website-builder/Sidebar";
import { PreviewFrame } from "./website-builder/PreviewFrame";
import { ViewportBar } from "./website-builder/ViewportBar";
import { PurchaseModal } from "./website-builder/PurchaseModal";
import type { ThemeData, SectionSettings, PaidThemeConfig, ActivePanel, ViewportSize } from "./website-builder/types";
import { DEFAULT_SECTIONS } from "./website-builder/constants";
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
  const headers = getAuthHeaders(user);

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
  const marketplace = useThemeMarketplace(
    theme, sections, setTheme, setSections,
    purchasedThemes, setPurchasedThemes,
    planCode, (msg: string) => { setSaveMessageDirect(msg); },
  );

  const { saving, saveMessage, setSaveMessage: setSaveMessageDirect, autoSaveStatus, save } = useSave(
    theme, sections, paidThemeConfig,
    marketplace.previewingPaidTheme, loading,
  );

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
      await fetch(`${API_BASE}/seller/theme-config`, {
        method: "PUT",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
    } catch { /* silent */ }
  }, [headers]);

  /* ---- Loading state ---- */
  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "4rem" }}>
        <div className="spinner" />
      </div>
    );
  }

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

  return (
    <div className="website-builder">
      {/* ====== Mobile overlay backdrop ====== */}
      {isMobile && mobileSidebarOpen && (
        <div
          onClick={() => setMobileSidebarOpen(false)}
          style={{
            position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
            background: "rgba(0,0,0,0.3)", zIndex: 99,
          }}
        />
      )}

      {/* ====== Sidebar ====== */}
      <Sidebar
        className={isMobile && mobileSidebarOpen ? "wb-sidebar--open" : undefined}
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

      {/* ====== Mobile Bottom Tab Bar ====== */}
      {isMobile && (
        <div className="wb-mobile-tabs">
          {[
            { id: "template" as ActivePanel, icon: "🎨", label: "Theme" },
            { id: "colors" as ActivePanel, icon: "🎯", label: "Colors" },
            { id: "hero" as ActivePanel, icon: "🖼️", label: "Hero" },
            { id: "products" as ActivePanel, icon: "👕", label: "Products" },
            { id: "footer" as ActivePanel, icon: "📋", label: "Footer" },
            { id: "seo" as ActivePanel, icon: "🔍", label: "SEO" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`wb-mobile-tab${mobileSidebarOpen && activePanel === tab.id ? " wb-mobile-tab--active" : ""}`}
              onClick={() => handleMobileTab(tab.id)}
            >
              <span className="wb-mobile-tab__icon">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
          <button
            type="button"
            className="wb-mobile-tab"
            onClick={save}
            disabled={saving}
            style={saving ? { opacity: 0.5 } : {}}
          >
            <span className="wb-mobile-tab__icon">{saving ? "⏳" : "💾"}</span>
            <span>{saving ? "..." : "Save"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
