/* ------------------------------------------------------------------ *
 *  F28: PrintQueuePanel — admin print file management dashboard        *
 * ------------------------------------------------------------------ */

import { useState, useCallback } from "react";

const BRAND_COLOR = "#7b2cbf";

type FulfillmentStatus = "submitted" | "printing" | "quality_check" | "shipped";

export interface PrintJob {
  id: string;
  orderRef: string;
  productName: string;
  color: string;
  colorHex: string;
  side: "front" | "back";
  status: FulfillmentStatus;
  createdAt: string;
  printFileUrl?: string;
}

type PrintQueuePanelProps = {
  jobs: PrintJob[];
  onStatusChange?: (jobId: string, status: FulfillmentStatus) => void;
  onBatchDownload?: (jobIds: string[]) => void;
};

const STATUS_CONFIG: Record<FulfillmentStatus, { label: string; color: string; bg: string }> = {
  submitted: { label: "Submitted", color: "#d97706", bg: "rgba(217,119,6,0.1)" },
  printing: { label: "Printing", color: "#2563eb", bg: "rgba(37,99,235,0.1)" },
  quality_check: { label: "QC Check", color: "#7c3aed", bg: "rgba(124,58,237,0.1)" },
  shipped: { label: "Shipped", color: "#16a34a", bg: "rgba(22,163,74,0.1)" },
};

const ALL_STATUSES: FulfillmentStatus[] = ["submitted", "printing", "quality_check", "shipped"];

/** Generate auto-named filename for a print job. */
export function printFileName(job: PrintJob): string {
  return `order-${job.orderRef}_${job.side}_${job.color.toLowerCase().replace(/\s+/g, "-")}.png`;
}

export function PrintQueuePanel({ jobs, onStatusChange, onBatchDownload }: PrintQueuePanelProps) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [statusFilter, setStatusFilter] = useState<FulfillmentStatus | "all">("all");
  const [search, setSearch] = useState("");

  const filtered = jobs.filter((j) => {
    if (statusFilter !== "all" && j.status !== statusFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        j.orderRef.toLowerCase().includes(q) ||
        j.productName.toLowerCase().includes(q) ||
        j.color.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const toggleSelect = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleAll = useCallback(() => {
    if (selected.size === filtered.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map((j) => j.id)));
    }
  }, [filtered, selected.size]);

  const handleBatchDownload = useCallback(() => {
    if (selected.size === 0) return;
    onBatchDownload?.(Array.from(selected));
  }, [selected, onBatchDownload]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, color: "#1e293b" }}>
          Print Queue
        </h3>
        <span style={{ fontSize: "0.72rem", color: "#94a3b8", fontWeight: 600 }}>
          {filtered.length} job{filtered.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Search + Filter */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          type="text"
          placeholder="Search orders..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            flex: 1, minWidth: 140, padding: "7px 12px", fontSize: "0.8rem",
            border: "1px solid rgba(0,0,0,0.1)", borderRadius: 8,
            outline: "none", background: "#fff",
          }}
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as FulfillmentStatus | "all")}
          style={{
            padding: "7px 10px", fontSize: "0.8rem",
            border: "1px solid rgba(0,0,0,0.1)", borderRadius: 8,
            background: "#fff", color: "#475569", outline: "none",
          }}
        >
          <option value="all">All Status</option>
          {ALL_STATUSES.map((s) => (
            <option key={s} value={s}>{STATUS_CONFIG[s].label}</option>
          ))}
        </select>
      </div>

      {/* Batch actions */}
      {selected.size > 0 && (
        <div style={{
          display: "flex", alignItems: "center", gap: 8,
          padding: "8px 12px", borderRadius: 10,
          background: "rgba(124,58,237,0.06)", border: "1px solid rgba(124,58,237,0.12)",
        }}>
          <span style={{ fontSize: "0.78rem", fontWeight: 600, color: BRAND_COLOR }}>
            {selected.size} selected
          </span>
          <button
            type="button"
            onClick={handleBatchDownload}
            style={{
              marginLeft: "auto", padding: "5px 12px", borderRadius: 6,
              border: "none", background: BRAND_COLOR, color: "#fff",
              fontSize: "0.75rem", fontWeight: 600, cursor: "pointer",
            }}
          >
            Download Selected
          </button>
        </div>
      )}

      {/* Job list */}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {/* Select all header */}
        {filtered.length > 0 && (
          <label style={{
            display: "flex", alignItems: "center", gap: 6,
            padding: "4px 8px", fontSize: "0.7rem", color: "#94a3b8",
            cursor: "pointer",
          }}>
            <input
              type="checkbox"
              checked={selected.size === filtered.length && filtered.length > 0}
              onChange={toggleAll}
              style={{ accentColor: BRAND_COLOR }}
            />
            Select all
          </label>
        )}

        {filtered.length === 0 ? (
          <div style={{
            textAlign: "center", padding: 32,
            background: "rgba(0,0,0,0.02)", borderRadius: 12,
            border: "1px dashed rgba(0,0,0,0.08)",
          }}>
            <div style={{ fontSize: "1.5rem", marginBottom: 8 }}>🖨</div>
            <p style={{ fontSize: "0.82rem", color: "#94a3b8", margin: 0 }}>
              No print jobs {statusFilter !== "all" ? `with status "${STATUS_CONFIG[statusFilter].label}"` : "found"}
            </p>
          </div>
        ) : (
          filtered.map((job) => {
            const cfg = STATUS_CONFIG[job.status];
            return (
              <div
                key={job.id}
                style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: "10px 12px", borderRadius: 10,
                  border: selected.has(job.id) ? `1px solid ${BRAND_COLOR}` : "1px solid rgba(0,0,0,0.06)",
                  background: selected.has(job.id) ? "rgba(124,58,237,0.03)" : "#fff",
                  transition: "all 0.15s ease",
                }}
              >
                <input
                  type="checkbox"
                  checked={selected.has(job.id)}
                  onChange={() => toggleSelect(job.id)}
                  style={{ accentColor: BRAND_COLOR, flexShrink: 0 }}
                />

                {/* Color swatch */}
                <div style={{
                  width: 24, height: 24, borderRadius: 6, flexShrink: 0,
                  background: job.colorHex,
                  border: "1px solid rgba(0,0,0,0.1)",
                }} />

                {/* Info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: "0.8rem", fontWeight: 600, color: "#1e293b",
                    overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                  }}>
                    {job.productName}
                  </div>
                  <div style={{ fontSize: "0.68rem", color: "#94a3b8", marginTop: 1 }}>
                    #{job.orderRef} · {job.side} · {job.color}
                  </div>
                </div>

                {/* Status badge */}
                <div style={{ position: "relative" }}>
                  <select
                    value={job.status}
                    onChange={(e) => onStatusChange?.(job.id, e.target.value as FulfillmentStatus)}
                    style={{
                      appearance: "none", padding: "4px 8px", borderRadius: 6,
                      border: "none", background: cfg.bg, color: cfg.color,
                      fontSize: "0.68rem", fontWeight: 700, cursor: "pointer",
                      outline: "none",
                    }}
                  >
                    {ALL_STATUSES.map((s) => (
                      <option key={s} value={s}>{STATUS_CONFIG[s].label}</option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Filename preview */}
      {selected.size > 0 && (
        <div style={{
          padding: "8px 10px", borderRadius: 8,
          background: "rgba(0,0,0,0.02)", fontSize: "0.68rem", color: "#64748b",
        }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Download filenames:</div>
          {filtered
            .filter((j) => selected.has(j.id))
            .slice(0, 5)
            .map((j) => (
              <div key={j.id} style={{ fontFamily: "monospace", fontSize: "0.65rem", color: "#94a3b8" }}>
                {printFileName(j)}
              </div>
            ))}
          {selected.size > 5 && (
            <div style={{ fontStyle: "italic", color: "#94a3b8" }}>
              ...and {selected.size - 5} more
            </div>
          )}
        </div>
      )}
    </div>
  );
}
