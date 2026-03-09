/* ------------------------------------------------------------------ *
 *  F13: HistoryPanel — Visual undo/redo timeline with thumbnails      *
 * ------------------------------------------------------------------ */

import { useEffect, useRef, useState } from "react";

const BRAND_COLOR = "#7b2cbf";

export interface HistorySnapshot {
  id: number;
  label?: string;
  timestamp: number;
  thumbnail: string | null; // data URL
  starred: boolean;
}

type HistoryPanelProps = {
  snapshots: HistorySnapshot[];
  currentIndex: number;
  onJumpTo: (index: number) => void;
  onStar: (index: number) => void;
  onLabel: (index: number, label: string) => void;
};

export function HistoryPanel({
  snapshots,
  currentIndex,
  onJumpTo,
  onStar,
  onLabel,
}: HistoryPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editLabel, setEditLabel] = useState("");

  // Auto-scroll to current snapshot
  useEffect(() => {
    if (scrollRef.current) {
      const el = scrollRef.current.children[currentIndex] as HTMLElement | undefined;
      el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [currentIndex]);

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}:${d.getSeconds().toString().padStart(2, "0")}`;
  };

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.06em" }}>
          History
        </span>
        <span style={{
          background: "rgba(255,255,255,0.5)", padding: "2px 9px", borderRadius: 12,
          fontSize: "0.7rem", fontWeight: 600, color: "#94a3b8", border: "1px solid rgba(0,0,0,0.04)",
        }}>
          {snapshots.length} states
        </span>
      </div>

      <div ref={scrollRef} style={{
        display: "grid", gap: 4, maxHeight: 400, overflowY: "auto",
        padding: 2,
      }}>
        {snapshots.map((snap, i) => {
          const isCurrent = i === currentIndex;
          return (
            <div
              key={snap.id}
              onClick={() => onJumpTo(i)}
              style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "6px 8px", borderRadius: 10, cursor: "pointer",
                background: isCurrent ? "rgba(123,44,191,0.08)" : "transparent",
                border: isCurrent ? `1px solid rgba(123,44,191,0.2)` : "1px solid transparent",
                transition: "all 0.15s ease",
              }}
            >
              {/* Thumbnail */}
              {snap.thumbnail ? (
                <img
                  src={snap.thumbnail}
                  alt={`State ${i + 1}`}
                  style={{
                    width: 40, height: 48, objectFit: "cover",
                    borderRadius: 6, border: "1px solid rgba(0,0,0,0.08)",
                    flexShrink: 0,
                  }}
                />
              ) : (
                <div style={{
                  width: 40, height: 48, borderRadius: 6,
                  background: "rgba(0,0,0,0.04)", flexShrink: 0,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: "0.6rem", color: "#94a3b8",
                }}>
                  {i + 1}
                </div>
              )}

              {/* Info */}
              <div style={{ flex: 1, minWidth: 0 }}>
                {editingId === snap.id ? (
                  <input
                    autoFocus
                    value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                    onBlur={() => { onLabel(i, editLabel); setEditingId(null); }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") { onLabel(i, editLabel); setEditingId(null); }
                      if (e.key === "Escape") setEditingId(null);
                    }}
                    style={{
                      width: "100%", padding: "2px 4px", fontSize: "0.72rem",
                      border: `1px solid ${BRAND_COLOR}`, borderRadius: 4,
                      outline: "none", background: "#fff",
                    }}
                  />
                ) : (
                  <div
                    onDoubleClick={() => { setEditingId(snap.id); setEditLabel(snap.label ?? `State ${i + 1}`); }}
                    style={{
                      fontSize: "0.72rem", fontWeight: isCurrent ? 600 : 400,
                      color: isCurrent ? "#1e293b" : "#64748b",
                      overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                    }}
                  >
                    {snap.label ?? `State ${i + 1}`}
                  </div>
                )}
                <div style={{ fontSize: "0.6rem", color: "#94a3b8" }}>
                  {formatTime(snap.timestamp)}
                </div>
              </div>

              {/* Star */}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onStar(i); }}
                style={{
                  background: "none", border: "none", cursor: "pointer",
                  fontSize: "0.8rem", padding: 2, flexShrink: 0,
                  opacity: snap.starred ? 1 : 0.3,
                  color: snap.starred ? "#F59E0B" : "#94a3b8",
                }}
                title={snap.starred ? "Unstar" : "Star this state"}
              >
                ★
              </button>
            </div>
          );
        })}
      </div>

      {snapshots.length === 0 && (
        <div style={{
          fontSize: "0.78rem", color: "#94a3b8", padding: "14px 6px", textAlign: "center",
          background: "rgba(255,255,255,0.3)", borderRadius: 12,
          border: "1px dashed rgba(0,0,0,0.08)",
        }}>
          No history yet — make changes to start tracking
        </div>
      )}
    </div>
  );
}
