import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { ThemeData, SectionSettings, PaidThemeConfig, ActivePanel } from "./types";
import { TEMPLATES } from "./constants";
import {
  BUILDER_NAV,
  SECTION_PANELS,
  SECTION_SUB_TABS,
  type BuilderNavItem,
} from "./sidebarConfig";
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

/* ------------------------------------------------------------------ *
 *  Website Builder sidebar — grouped Shopify-style nav.               *
 *                                                                     *
 *  Structure:                                                         *
 *    ┌─────────────────────┐  ┌──────────────────────────┐            *
 *    │  [Preview] [Publish]│  │                          │            *
 *    ├─────────────────────┤  │                          │            *
 *    │  CONTENT            │  │     Active panel content │            *
 *    │   Pages  (soon)     │  │     (template / colors / │            *
 *    │   Sections   ●      │  │      hero / products /…) │            *
 *    │   Products          │  │                          │            *
 *    │                     │  │                          │            *
 *    │  STYLE              │  │                          │            *
 *    │   Theme             │  │                          │            *
 *    │   Colors            │  │                          │            *
 *    │   Typography (soon) │  │                          │            *
 *    │                     │  │                          │            *
 *    │  STORE              │  │                          │            *
 *    │   Navigation (soon) │  │                          │            *
 *    │   SEO               │  │                          │            *
 *    │   Settings          │  │                          │            *
 *    └─────────────────────┘  └──────────────────────────┘            *
 *                                                                     *
 *  Config lives in sidebarConfig.ts so the component stays mostly    *
 *  presentational. Items flagged comingSoon render as greyed-out     *
 *  non-clickable pills with a "soon" badge rather than shipping fake *
 *  placeholder panels.                                                *
 * ------------------------------------------------------------------ */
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
  const activeTmpl = TEMPLATES.find((t) => t.id === theme.templateId);
  const isPaidTheme = !!(activeTmpl && !activeTmpl.isFree);

  /* Filter Effects out of the sub-tabs for free themes — preserves the
   * previous sidebar's behaviour. */
  const visibleSubTabs = SECTION_SUB_TABS.filter((s) => !s.paidOnly || isPaidTheme);

  /* A nav item is "active" when its `opens` panel is open, OR — for
   * the Sections virtual group — any of the sub-panels is open. */
  const isItemActive = (item: BuilderNavItem) => {
    if (!item.opens) return false;
    if (item.id === "sections") return SECTION_PANELS.includes(activePanel);
    return activePanel === item.opens;
  };

  const storeHref = theme.storeSlug ? `/store/${theme.storeSlug}` : null;

  return (
    <aside className={`wb-sidebar${className ? ` ${className}` : ""}`}>
      <div className="wb-sidebar__nav">
        {/* ---- Primary CTAs (Preview / Publish) ---- */}
        <div className="wb-sidebar__cta-row">
          {storeHref ? (
            <a
              href={storeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="wb-sidebar__cta wb-sidebar__cta--secondary"
              title="Open the live store in a new tab"
            >
              <span aria-hidden>{"\u{1F441}"}</span> Preview Store
            </a>
          ) : (
            <button
              type="button"
              className="wb-sidebar__cta wb-sidebar__cta--secondary"
              disabled
              title="Preview available once your store slug is set"
            >
              <span aria-hidden>{"\u{1F441}"}</span> Preview Store
            </button>
          )}
          <button
            type="button"
            onClick={save}
            disabled={saving || !!previewingPaidTheme}
            className="wb-sidebar__cta wb-sidebar__cta--primary"
            title={previewingPaidTheme ? "Purchase this theme to publish changes" : "Publish all pending changes"}
          >
            {previewingPaidTheme
              ? "Purchase to Publish"
              : saving
                ? "Publishing\u2026"
                : "Publish Changes"}
          </button>
          {saveMessage && (
            <small
              style={{
                color: saveMessage === "Saved!" ? "#16a34a" : "#dc2626",
                fontSize: "0.72rem",
                fontWeight: 600,
                padding: "0 4px",
              }}
            >
              {saveMessage}
            </small>
          )}
        </div>

        {/* ---- Grouped nav sections ---- */}
        {BUILDER_NAV.map((group) => (
          <div key={group.section} className="wb-sidebar__group">
            <div className="wb-sidebar__group-label">{group.section}</div>
            {group.items.map((item) => {
              const active = isItemActive(item);
              const disabled = !!item.comingSoon;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  aria-current={active ? "page" : undefined}
                  className={`wb-sidebar__link${active ? " wb-sidebar__link--active" : ""}${disabled ? " wb-sidebar__link--disabled" : ""}`}
                  onClick={() => {
                    if (disabled || !item.opens) return;
                    setActivePanel(active ? null : item.opens);
                  }}
                  title={disabled ? item.comingSoonHint : item.label}
                >
                  <span className="wb-sidebar__link-icon" aria-hidden>{item.icon}</span>
                  <span className="wb-sidebar__link-label">{item.label}</span>
                  {disabled && (
                    <span className="wb-sidebar__soon-badge" aria-label="coming soon">soon</span>
                  )}
                </button>
              );
            })}
          </div>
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
            {/* Sub-chooser for the Sections virtual group. */}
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
                {visibleSubTabs.map((sub) => {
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
    </aside>
  );
}
