import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { ThemeData, SectionSettings, PaidThemeConfig, ActivePanel } from "./types";
import { TEMPLATES } from "./constants";
import {
  TemplatePanel,
  ColorsPanel,
  HeroPanel,
  ProductsPanel,
  FooterPanel,
  SeoPanel,
  EffectsPanel,
} from "./panels";

interface SidebarProps {
  theme: ThemeData;
  sections: SectionSettings;
  activePanel: ActivePanel;
  setActivePanel: (panel: ActivePanel) => void;
  planCode: string;
  purchasedThemes: Set<string>;
  previewingPaidTheme: string | null;
  saving: boolean;
  saveMessage: string;
  paidThemeConfig: PaidThemeConfig;
  uploadingLogo: boolean;
  setUploadingLogo: (v: boolean) => void;
  uploadingBanner: boolean;
  uploadingOg: boolean;
  setUploadingOg: (v: boolean) => void;
  uploadingFavicon: boolean;
  setUploadingFavicon: (v: boolean) => void;
  updateTheme: <K extends keyof ThemeData>(key: K, value: ThemeData[K]) => void;
  debouncedUpdateTheme: <K extends keyof ThemeData>(key: K, value: ThemeData[K]) => void;
  updateSection: <K extends keyof SectionSettings>(section: K, data: Partial<SectionSettings[K]>) => void;
  debouncedUpdateSection: <K extends keyof SectionSettings>(section: K, data: Partial<SectionSettings[K]>) => void;
  setSections: React.Dispatch<React.SetStateAction<SectionSettings>>;
  applyTemplate: (templateId: string) => void;
  applyPalette: (primary: string, secondary: string) => void;
  handleFileUpload: (
    e: React.ChangeEvent<HTMLInputElement>,
    field: "logoUrl" | "faviconUrl" | "ogImageUrl",
    setUploading: (v: boolean) => void,
  ) => void;
  handleBannerUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  savePaidThemeConfig: (config: PaidThemeConfig) => void;
  save: () => void;
  className?: string;
}

export function Sidebar({
  theme,
  sections,
  activePanel,
  setActivePanel,
  planCode,
  purchasedThemes,
  previewingPaidTheme,
  saving,
  saveMessage,
  paidThemeConfig,
  uploadingLogo,
  setUploadingLogo,
  uploadingBanner,
  uploadingOg,
  setUploadingOg,
  uploadingFavicon,
  setUploadingFavicon,
  updateTheme,
  debouncedUpdateTheme,
  updateSection,
  debouncedUpdateSection,
  setSections,
  applyTemplate,
  applyPalette,
  handleFileUpload,
  handleBannerUpload,
  savePaidThemeConfig,
  save,
  className,
}: SidebarProps) {
  const tabs: { id: ActivePanel & string; icon: string; label: string }[] = [
    { id: "template", icon: "\uD83C\uDFA8", label: "Theme" },
    { id: "colors", icon: "\uD83C\uDFAF", label: "Colors" },
    { id: "hero", icon: "\uD83D\uDDBC\uFE0F", label: "Hero" },
    { id: "products", icon: "\uD83D\uDC55", label: "Products" },
    { id: "footer", icon: "\uD83D\uDCCB", label: "Footer" },
    { id: "seo", icon: "\uD83D\uDD0D", label: "SEO" },
  ];

  // Add effects tab for paid themes
  const activeTmpl = TEMPLATES.find((t) => t.id === theme.templateId);
  if (activeTmpl && !activeTmpl.isFree) {
    tabs.push({ id: "effects", icon: "\u2728", label: "Effects" });
  }

  return (
    <aside className={`wb-sidebar${className ? ` ${className}` : ""}`}>
      <div className="wb-sidebar__tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`wb-sidebar__tab ${activePanel === tab.id ? "wb-sidebar__tab--active" : ""}`}
            onClick={() => setActivePanel(activePanel === tab.id ? null : tab.id)}
          >
            <span>{tab.icon}</span>
            <span className="wb-sidebar__tab-label">{tab.label}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {activePanel && (
          <motion.div
            key={activePanel}
            initial={{ x: -20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -20, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="wb-sidebar__panel"
          >
            {activePanel === "template" && (
              <TemplatePanel
                theme={theme}
                purchasedThemes={purchasedThemes}
                previewingPaidTheme={previewingPaidTheme}
                planCode={planCode}
                uploadingLogo={uploadingLogo}
                setUploadingLogo={setUploadingLogo}
                updateTheme={updateTheme}
                applyTemplate={applyTemplate}
                handleFileUpload={handleFileUpload}
              />
            )}

            {activePanel === "colors" && (
              <ColorsPanel
                theme={theme}
                sections={sections}
                updateTheme={updateTheme}
                debouncedUpdateTheme={debouncedUpdateTheme}
                updateSection={updateSection}
                debouncedUpdateSection={debouncedUpdateSection}
                applyPalette={applyPalette}
              />
            )}

            {activePanel === "hero" && (
              <HeroPanel
                theme={theme}
                sections={sections}
                uploadingBanner={uploadingBanner}
                planCode={planCode}
                updateTheme={updateTheme}
                debouncedUpdateTheme={debouncedUpdateTheme}
                updateSection={updateSection}
                setSections={setSections}
                handleBannerUpload={handleBannerUpload}
              />
            )}

            {activePanel === "products" && (
              <ProductsPanel
                theme={theme}
                sections={sections}
                updateTheme={updateTheme}
                updateSection={updateSection}
              />
            )}

            {activePanel === "footer" && (
              <FooterPanel
                theme={theme}
                sections={sections}
                updateTheme={updateTheme}
                updateSection={updateSection}
              />
            )}

            {activePanel === "seo" && (
              <SeoPanel
                theme={theme}
                planCode={planCode}
                uploadingOg={uploadingOg}
                uploadingFavicon={uploadingFavicon}
                setUploadingOg={setUploadingOg}
                setUploadingFavicon={setUploadingFavicon}
                updateTheme={updateTheme}
                handleFileUpload={handleFileUpload}
              />
            )}

            {activePanel === "effects" && (
              <EffectsPanel
                theme={theme}
                paidThemeConfig={paidThemeConfig}
                savePaidThemeConfig={savePaidThemeConfig}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Save */}
      <div className="wb-sidebar__save">
        <button type="button" className="btn btn-full" onClick={save} disabled={saving || !!previewingPaidTheme}>
          {previewingPaidTheme ? "Purchase Theme to Save" : saving ? "Saving\u2026" : "Save & Publish"}
        </button>
        {saveMessage && <small style={{ color: saveMessage === "Saved!" ? "var(--color-success)" : "var(--color-danger)", marginTop: "0.25rem" }}>{saveMessage}</small>}
      </div>
    </aside>
  );
}
