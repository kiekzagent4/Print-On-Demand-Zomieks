import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import type { ThemeData, ViewportSize } from "./types";
import { TEMPLATES } from "./constants";

interface ViewportBarProps {
  theme: ThemeData;
  viewport: ViewportSize;
  setViewport: (v: ViewportSize) => void;
  autoSaveStatus: "" | "saving" | "saved" | "error";
  historyIndex: number;
  historyLength: number;
  undo: () => void;
  redo: () => void;
  previewingPaidTheme: string | null;
  purchasing: boolean;
  cancelPreview: () => void;
  handlePurchaseTheme: (themeId: string) => void;
}

export function ViewportBar({
  theme,
  viewport,
  setViewport,
  autoSaveStatus,
  historyIndex,
  historyLength,
  undo,
  redo,
  previewingPaidTheme,
  purchasing,
  cancelPreview,
  handlePurchaseTheme,
}: ViewportBarProps) {
  const navigate = useNavigate();
  return (
    <>
      <div className="wb-viewport-bar" style={{ display: 'flex', gap: '8px', background: 'var(--color-surface)', padding: '8px 12px', borderRadius: '12px', boxShadow: 'var(--shadow-sm)', flexWrap: 'wrap', alignItems: 'center' }}>
        {/* Undo/Redo */}
        <div style={{ display: 'flex', gap: '4px', borderRight: '1px solid var(--color-border)', paddingRight: '8px', marginRight: '4px' }}>
          <button type="button" onClick={undo} disabled={historyIndex <= 0} style={{ background: 'transparent', border: 'none', cursor: historyIndex <= 0 ? 'not-allowed' : 'pointer', opacity: historyIndex <= 0 ? 0.3 : 1, fontSize: '1rem', padding: '4px 6px', borderRadius: '6px' }} title="Undo (Ctrl+Z)">{"\u21A9\uFE0F"}</button>
          <button type="button" onClick={redo} disabled={historyIndex >= historyLength - 1} style={{ background: 'transparent', border: 'none', cursor: historyIndex >= historyLength - 1 ? 'not-allowed' : 'pointer', opacity: historyIndex >= historyLength - 1 ? 0.3 : 1, fontSize: '1rem', padding: '4px 6px', borderRadius: '6px' }} title="Redo (Ctrl+Y)">{"\u21AA\uFE0F"}</button>
        </div>

        {(["desktop", "tablet", "mobile"] as ViewportSize[]).map((v) => (
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            key={v}
            type="button"
            className={`wb-viewport-btn ${viewport === v ? "wb-viewport-btn--active" : ""}`}
            onClick={() => setViewport(v)}
            style={{
              background: viewport === v ? 'rgba(123, 44, 191, 0.1)' : 'transparent',
              color: viewport === v ? 'var(--color-primary)' : 'var(--color-text-muted)',
              fontWeight: viewport === v ? 600 : 400
            }}
          >
            {v === "desktop" ? "\uD83D\uDDA5\uFE0F" : v === "tablet" ? "\uD83D\uDCF1" : "\uD83D\uDCF2"} {v.charAt(0).toUpperCase() + v.slice(1)}
          </motion.button>
        ))}
        {theme.storeSlug && (
          <a href={`/store/${theme.storeSlug}`} target="_blank" rel="noopener noreferrer" className="wb-viewport-link" style={{ background: 'var(--color-primary)', color: '#fff', padding: '6px 12px', borderRadius: '8px', textDecoration: 'none', fontWeight: 600 }}>Open Live Store {"\u2197"}</a>
        )}
        {autoSaveStatus && (
          <span style={{ fontSize: '0.7rem', color: autoSaveStatus === 'saved' ? 'var(--color-success)' : autoSaveStatus === 'error' ? 'var(--color-danger)' : 'var(--color-text-muted)', fontWeight: 500, marginLeft: 'auto' }}>
            {autoSaveStatus === 'saving' ? '\u23F3 Auto-saving\u2026' : autoSaveStatus === 'saved' ? '\u2713 Auto-saved' : '\u26A0 Save failed'}
          </span>
        )}
      </div>

      {/* Paid Theme Preview Banner */}
      <AnimatePresence>
        {previewingPaidTheme && (() => {
          const tmpl = TEMPLATES.find((t) => t.id === previewingPaidTheme);
          if (!tmpl) return null;
          return (
            <motion.div
              key="preview-banner"
              initial={{ y: -20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -20, opacity: 0 }}
              transition={{ duration: 0.25 }}
              style={{
                background: 'linear-gradient(135deg, #7c3aed, #6366f1)',
                color: '#fff',
                padding: '14px 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderRadius: '12px',
                margin: '0 0 12px',
                gap: '12px',
                boxShadow: '0 4px 20px rgba(99,102,241,0.3)',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                  Previewing: {tmpl.name}
                </div>
                <div style={{ opacity: 0.85, fontSize: '0.8rem' }}>
                  Subscribe &amp; upgrade your plan to unlock premium themes
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={cancelPreview}
                  style={{
                    background: 'rgba(255,255,255,0.15)',
                    color: '#fff',
                    border: '1px solid rgba(255,255,255,0.3)',
                    padding: '8px 16px',
                    borderRadius: '8px',
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                  }}
                >
                  Cancel Preview
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/dashboard/settings?tab=billing")}
                  style={{
                    background: '#fff',
                    color: '#7c3aed',
                    border: 'none',
                    padding: '8px 20px',
                    borderRadius: '8px',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                  }}
                >
                  {purchasing ? 'Processing\u2026' : 'Upgrade to Pro'}
                </button>
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </>
  );
}
