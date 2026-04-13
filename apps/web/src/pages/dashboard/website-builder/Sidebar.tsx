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
  /* Top-tier tabs — 5 grouped surfaces. "Sections" is a virtual tab that
     groups the page-section editors (Hero / Footer / Effects) under one
     entry point with a sub-chooser, since each one used to live as its
     own top-tab and the strip felt cluttered.

     We use a string union here — not the ActivePanel type — because
     "sections" is virtual: clicking it sets activePanel to "hero" by
     default and then the sub-chooser inside the panel switches between
     hero / footer / effects. The ActivePanel type is unchanged so all
     downstream panel components keep working. */
  type TopTabId = "template" | "colors" | "sections" | "products" | "settings";
  const SECTION_PANELS: ActivePanel[] = ["hero", "footer", "effects"];

  const activeTmpl = TEMPLATES.find((t) => t.id === theme.templateId);
  const isPaidTheme = !!(activeTmpl && !activeTmpl.isFree);

  const topTabs: { id: TopTabId; icon: string; label: string; opens: ActivePanel }[] = [
    { id: "template", icon: "\uD83C\uDFA8", label: "Theme",    opens: "template" },
    { id: "colors",   icon: "\uD83C\uDFAF", label: "Colors",   opens: "colors" },
    { id: "sections", icon: "\uD83D\uDDBC\uFE0F", label: "Sections", opens: "hero" },
    { id: "products", icon: "\uD83D\uDC55", label: "Products", opens: "products" },
    { id: "settings", icon: "\u2699\uFE0F", label: "Settings", opens: "seo" },
  ];

  /* Sub-tabs that show INSIDE the panel area when "Sections" is active.
     Effects only appears for paid themes (preserves the existing rule
     from the previous tab strip). */
  const sectionSubTabs: { id: ActivePanel; label: string }[] = [
    { id: "hero",    label: "Hero" },
    { id: "footer",  label: "Footer" },
    ...(isPaidTheme ? [{ id: "effects" as ActivePanel, label: "Effects" }] : []),
  ];

  /* A top-tab is "active" when its underlying panel is open. For
     "Sections" this is true for any of the section sub-panels. */
  const isTopActive = (tab: typeof topTabs[number]) =>
    tab.id === "sections"
      ? SECTION_PANELS.includes(activePanel)
      : activePanel === tab.opens;

  return (
    <aside className={`wb-sidebar${className ? ` ${className}` : ""}`}>
      <div className="wb-sidebar__tabs">
        {topTabs.map((tab) => {
          const active = isTopActive(tab);
          return (
            <button
              key={tab.id}
              type="button"
              className={`wb-sidebar__tab ${active ? "wb-sidebar__tab--active" : ""}`}
              onClick={() => setActivePanel(active ? null : tab.opens)}
              title={tab.label}
            >
              <span>{tab.icon}</span>
              <span className="wb-sidebar__tab-label">{tab.label}</span>
            </button>
          );
        })}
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
            {/* Sub-chooser — only shown when a Sections sub-panel is open.
                Pill-style buttons matching the pattern used elsewhere in
                the app. */}
            {SECTION_PANELS.includes(activePanel) && (
              <div
                role="tablist"
                aria-label="Section editor"
                style={{
                  display: "flex",
                  gap: 6,
                  padding: "0 0 12px",
                  marginBottom: 12,
                  borderBottom: "1px solid rgba(15,23,42,0.08)",
                }}
              >
                {sectionSubTabs.map((sub) => {
                  const subActive = activePanel === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      role="tab"
                      aria-selected={subActive}
                      onClick={() => setActivePanel(sub.id)}
                      style={{
                        padding: "5px 12px",
                        borderRadius: 999,
                        border: "1px solid",
                        borderColor: subActive ? "transparent" : "rgba(15,23,42,0.08)",
                        background: subActive ? "linear-gradient(135deg, #7c3aed, #a855f7)" : "#f1f5f9",
                        color: subActive ? "#fff" : "#475569",
                        fontWeight: 700,
                        fontSize: "0.78rem",
                        cursor: "pointer",
                        transition: "background 150ms ease, color 150ms ease",
                      }}
                    >
                      {sub.label}
                    </button>
                  );
                })}
              </div>
            )}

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
