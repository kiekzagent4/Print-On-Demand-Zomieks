import { motion, AnimatePresence } from "framer-motion";
import { useEffect } from "react";

type Shortcut = { key: string; label: string; category: string };

interface Props {
  isOpen: boolean;
  onClose: () => void;
  shortcuts: Shortcut[];
}

function KbdKey({ children }: { children: string }) {
  return (
    <kbd style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      minWidth: 24, height: 24, padding: "0 6px",
      borderRadius: 6, fontSize: "0.75rem", fontWeight: 600,
      fontFamily: "var(--font-mono, monospace)",
      background: "var(--color-surface-hover, #f1f3f5)",
      border: "1px solid var(--color-border, #e2e5ea)",
      color: "var(--color-text-secondary, #3b434c)",
      boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
    }}>
      {children}
    </kbd>
  );
}

export function KeyboardShortcutsModal({ isOpen, onClose, shortcuts }: Props) {
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  // Group shortcuts by category
  const grouped = shortcuts.reduce<Record<string, Shortcut[]>>((acc, s) => {
    (acc[s.category] ||= []).push(s);
    return acc;
  }, {});

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            style={{
              position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)",
              zIndex: 10001, backdropFilter: "blur(4px)",
            }}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            style={{
              position: "fixed", top: "50%", left: "50%",
              transform: "translate(-50%, -50%)",
              width: 420, maxWidth: "90vw", maxHeight: "80vh",
              background: "var(--color-surface, white)",
              borderRadius: 16, padding: "1.5rem",
              boxShadow: "0 24px 48px rgba(0,0,0,0.12)",
              zIndex: 10002, overflowY: "auto",
              border: "1px solid var(--color-border, #e2e5ea)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700, color: "var(--color-text)" }}>
                Keyboard Shortcuts
              </h3>
              <button type="button" onClick={onClose}
                aria-label="Close"
                style={{
                  background: "var(--color-surface-hover, #f3f4f6)", border: "none",
                  width: 28, height: 28, borderRadius: 6, cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: "var(--color-text-muted)",
                }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            {Object.entries(grouped).map(([category, items]) => (
              <div key={category} style={{ marginBottom: 16 }}>
                <div style={{
                  fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase",
                  letterSpacing: "0.05em", color: "var(--color-text-muted, #6b7581)",
                  marginBottom: 8,
                }}>
                  {category}
                </div>
                {items.map((shortcut) => (
                  <div key={shortcut.key} style={{
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                    padding: "8px 0", borderBottom: "1px solid var(--color-border-light, #f1f3f5)",
                  }}>
                    <span style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)" }}>
                      {shortcut.label}
                    </span>
                    <div style={{ display: "flex", gap: 4 }}>
                      {shortcut.key.split(" ").map((k, i) => (
                        <span key={i} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          {i > 0 && <span style={{ fontSize: "0.7rem", color: "var(--color-text-muted)" }}>then</span>}
                          <KbdKey>{k === "/" ? "/" : k === "?" ? "?" : k.toUpperCase()}</KbdKey>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ))}

            <div style={{
              fontSize: "0.75rem", color: "var(--color-text-muted, #6b7581)",
              textAlign: "center", marginTop: 8, paddingTop: 12,
              borderTop: "1px solid var(--color-border-light, #f1f3f5)",
            }}>
              Press <KbdKey>ESC</KbdKey> to close
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
