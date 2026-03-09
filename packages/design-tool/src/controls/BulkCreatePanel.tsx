/* ------------------------------------------------------------------ *
 *  F24: BulkCreatePanel — create multiple product variants at once     *
 * ------------------------------------------------------------------ */

import { useState } from "react";
import { TSHIRT_COLORS } from "../templates/tshirt";

const BRAND_COLOR = "#7b2cbf";

type BulkCreatePanelProps = {
  onCreateBulk: (options: BulkCreateOptions) => void;
  onClose: () => void;
  basePrice: number;
};

export interface BulkCreateOptions {
  selectedColors: string[];
  markup: number;
  textVariants: string[];
}

export function BulkCreatePanel({ onCreateBulk, onClose, basePrice }: BulkCreatePanelProps) {
  const [selectedColors, setSelectedColors] = useState<string[]>(["#FFFFFF", "#1A1A1A"]);
  const [markup, setMarkup] = useState(60);
  const [textVariants, setTextVariants] = useState<string[]>([""]);

  const toggleColor = (hex: string) => {
    setSelectedColors((prev) =>
      prev.includes(hex) ? prev.filter((c) => c !== hex) : [...prev, hex],
    );
  };

  const addVariant = () => setTextVariants((prev) => [...prev, ""]);
  const removeVariant = (i: number) => setTextVariants((prev) => prev.filter((_, idx) => idx !== i));
  const updateVariant = (i: number, val: string) => setTextVariants((prev) => prev.map((v, idx) => idx === i ? val : v));

  const totalProducts = selectedColors.length * Math.max(1, textVariants.filter((v) => v.trim()).length || 1);

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 1000,
      background: "rgba(0,0,0,0.5)", backdropFilter: "blur(8px)",
      display: "flex", alignItems: "center", justifyContent: "center",
    }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{
        width: 480, maxHeight: "85vh", overflowY: "auto",
        background: "#fff", borderRadius: 20, padding: 28,
        boxShadow: "0 24px 80px rgba(0,0,0,0.25)",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#1e293b" }}>
            Bulk Create Products
          </h2>
          <button type="button" onClick={onClose}
            style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "#94a3b8" }}>
            ×
          </button>
        </div>

        {/* Color Selection */}
        <div style={{ marginBottom: 20 }}>
          <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em", display: "block", marginBottom: 8 }}>
            Colors ({selectedColors.length} selected)
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {TSHIRT_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                onClick={() => toggleColor(c.hex)}
                title={c.name}
                style={{
                  width: 36, height: 36, borderRadius: 8,
                  background: c.hex,
                  border: selectedColors.includes(c.hex) ? `3px solid ${BRAND_COLOR}` : "2px solid rgba(0,0,0,0.1)",
                  cursor: "pointer", position: "relative",
                  boxShadow: selectedColors.includes(c.hex) ? `0 0 0 2px ${BRAND_COLOR}40` : "none",
                }}
              >
                {selectedColors.includes(c.hex) && (
                  <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: c.hex === "#FFFFFF" ? "#000" : "#fff", fontWeight: 700, fontSize: "0.8rem" }}>
                    ✓
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Text Variants */}
        <div style={{ marginBottom: 20 }}>
          <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em", display: "block", marginBottom: 8 }}>
            Text Variants (optional)
          </label>
          <div style={{ display: "grid", gap: 6 }}>
            {textVariants.map((v, i) => (
              <div key={i} style={{ display: "flex", gap: 6 }}>
                <input
                  type="text"
                  value={v}
                  onChange={(e) => updateVariant(i, e.target.value)}
                  placeholder={`Variant ${i + 1} text...`}
                  style={{
                    flex: 1, padding: "8px 12px", fontSize: "0.82rem",
                    border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8,
                    outline: "none", background: "#fff",
                  }}
                />
                {textVariants.length > 1 && (
                  <button type="button" onClick={() => removeVariant(i)}
                    style={{ padding: "4px 10px", borderRadius: 8, border: "1px solid rgba(0,0,0,0.06)", background: "#fff", cursor: "pointer", color: "#ef4444", fontSize: "0.8rem" }}>
                    ×
                  </button>
                )}
              </div>
            ))}
            <button type="button" onClick={addVariant}
              style={{ padding: "6px 12px", borderRadius: 8, border: "1px dashed rgba(0,0,0,0.1)", background: "transparent", cursor: "pointer", fontSize: "0.75rem", color: "#64748b" }}>
              + Add variant
            </button>
          </div>
        </div>

        {/* Markup */}
        <div style={{ marginBottom: 20 }}>
          <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em", display: "block", marginBottom: 8 }}>
            Markup (R)
          </label>
          <input type="number" min={0} value={markup}
            onChange={(e) => setMarkup(Number(e.target.value))}
            style={{ width: "100%", padding: "8px 12px", fontSize: "0.85rem", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8, outline: "none", boxSizing: "border-box" }}
          />
          <div style={{ fontSize: "0.72rem", color: "#64748b", marginTop: 4 }}>
            Sale price: R{(basePrice + markup).toFixed(2)} per item
          </div>
        </div>

        {/* Summary & Create */}
        <div style={{
          padding: "12px 16px", background: "rgba(123,44,191,0.04)",
          borderRadius: 12, marginBottom: 16, border: "1px solid rgba(123,44,191,0.1)",
        }}>
          <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#1e293b" }}>
            Will create {totalProducts} product{totalProducts !== 1 ? "s" : ""}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748b", marginTop: 2 }}>
            {selectedColors.length} color{selectedColors.length !== 1 ? "s" : ""}
            {textVariants.filter((v) => v.trim()).length > 0 &&
              ` × ${textVariants.filter((v) => v.trim()).length} text variant${textVariants.filter((v) => v.trim()).length !== 1 ? "s" : ""}`
            }
          </div>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={onClose}
            style={{ flex: 1, padding: "10px 16px", borderRadius: 12, border: "1px solid rgba(0,0,0,0.06)", background: "#fff", cursor: "pointer", fontWeight: 600, fontSize: "0.82rem", color: "#64748b" }}>
            Cancel
          </button>
          <button type="button"
            disabled={selectedColors.length === 0}
            onClick={() => onCreateBulk({ selectedColors, markup, textVariants: textVariants.filter((v) => v.trim()) })}
            style={{
              flex: 2, padding: "10px 16px", borderRadius: 12, border: "none",
              background: selectedColors.length > 0 ? `linear-gradient(135deg, ${BRAND_COLOR}, #a855f7)` : "#e2e8f0",
              cursor: selectedColors.length > 0 ? "pointer" : "default",
              fontWeight: 700, fontSize: "0.85rem", color: "#fff",
              boxShadow: selectedColors.length > 0 ? "0 4px 12px rgba(123,44,191,0.2)" : "none",
            }}>
            Create {totalProducts} Products
          </button>
        </div>
      </div>
    </div>
  );
}
