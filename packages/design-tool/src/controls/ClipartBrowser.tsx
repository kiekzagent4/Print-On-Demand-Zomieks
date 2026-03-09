/* ------------------------------------------------------------------ *
 *  F10: ClipartBrowser — browse and insert SVG clipart                 *
 * ------------------------------------------------------------------ */

import { useState } from "react";
import { CLIPART_LIBRARY, CLIPART_CATEGORIES, type ClipartCategory, type ClipartItem } from "../clipart/clipartLibrary";

const BRAND_COLOR = "#7b2cbf";

type ClipartBrowserProps = {
  onInsert: (item: ClipartItem) => void;
};

export function ClipartBrowser({ onInsert }: ClipartBrowserProps) {
  const [category, setCategory] = useState<ClipartCategory | "all">("all");
  const [search, setSearch] = useState("");

  const filtered = CLIPART_LIBRARY.filter((item) => {
    if (category !== "all" && item.category !== category) return false;
    if (search) {
      const q = search.toLowerCase();
      return item.name.toLowerCase().includes(q) || item.tags.some((t) => t.includes(q));
    }
    return true;
  });

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {/* Search */}
      <input
        type="text"
        placeholder="Search clipart..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{
          padding: "8px 12px", fontSize: "0.82rem", border: "1px solid rgba(0,0,0,0.08)",
          borderRadius: 10, outline: "none", background: "#fff", color: "#1e293b",
        }}
      />

      {/* Category filters */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
        <button
          type="button"
          onClick={() => setCategory("all")}
          style={{
            padding: "4px 10px", borderRadius: 8, border: "1px solid rgba(0,0,0,0.06)",
            background: category === "all" ? BRAND_COLOR : "#fff",
            color: category === "all" ? "#fff" : "#64748b",
            cursor: "pointer", fontSize: "0.7rem", fontWeight: 600,
          }}
        >
          All
        </button>
        {CLIPART_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            style={{
              padding: "4px 10px", borderRadius: 8, border: "1px solid rgba(0,0,0,0.06)",
              background: category === cat.id ? BRAND_COLOR : "#fff",
              color: category === cat.id ? "#fff" : "#64748b",
              cursor: "pointer", fontSize: "0.7rem", fontWeight: 600,
            }}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
        {filtered.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onInsert(item)}
            title={item.name}
            style={{
              width: "100%", aspectRatio: "1", borderRadius: 10,
              border: "1px solid rgba(0,0,0,0.06)", background: "#fff",
              cursor: "pointer", padding: 8, display: "flex",
              flexDirection: "column", alignItems: "center", justifyContent: "center",
              gap: 4, transition: "all 0.15s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = BRAND_COLOR;
              e.currentTarget.style.background = "rgba(123,44,191,0.04)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = "rgba(0,0,0,0.06)";
              e.currentTarget.style.background = "#fff";
            }}
          >
            <svg viewBox="0 0 100 100" width="48" height="48" style={{ fill: "#475569" }}>
              <path d={item.svgPath} fillRule="evenodd" />
            </svg>
            <span style={{ fontSize: "0.55rem", color: "#94a3b8", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" }}>
              {item.name}
            </span>
          </button>
        ))}
      </div>

      {filtered.length === 0 && (
        <div style={{ fontSize: "0.78rem", color: "#94a3b8", textAlign: "center", padding: 20 }}>
          No clipart found
        </div>
      )}
    </div>
  );
}
