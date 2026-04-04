/**
 * SandboxChartEditor — double-click a chart to edit its data points.
 * Only activates for sandbox users. Wraps any chart container.
 */
import { useState, useEffect } from "react";
import { API_BASE, authFetch } from "../lib/api";

function isSandboxUser(): boolean {
  try {
    const u = JSON.parse(localStorage.getItem("zomieks_auth") || "{}");
    return u.isSandbox === true;
  } catch { return false; }
}

type DataPoint = { date: string; views?: number; orders?: number; revenue?: number; earnings?: number };

type Props = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  children: any;
  /** Current chart data points */
  data: DataPoint[];
  /** Called after save with updated data */
  onSaved?: (newData: DataPoint[]) => void;
  /** Label shown in the modal header */
  label?: string;
};

export function SandboxChartEditor({ children, data, onSaved, label = "Chart Data" }: Props) {
  const [editing, setEditing] = useState(false);
  const [rows, setRows] = useState<DataPoint[]>([]);
  const [saving, setSaving] = useState(false);
  const sandbox = isSandboxUser();

  useEffect(() => { if (editing) setRows(data && data.length > 0 ? [...data] : generateDefaultDays()); }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps

  // Non-sandbox: render children directly with NO wrapper div
  if (!sandbox) return <>{children as React.ReactNode}</>;

  const updateRow = (i: number, key: keyof DataPoint, val: string) => {
    setRows((prev) => prev.map((r, idx) => idx === i ? { ...r, [key]: key === "date" ? val : parseFloat(val.replace(",", ".")) || 0 } : r));
  };

  const save = async () => {
    setSaving(true);
    const revenueOverTime = rows.map((r) => ({
      date: r.date,
      revenue: r.revenue ?? 0,
      orders: r.orders ?? 0,
    }));
    try {
      await authFetch(`${API_BASE}/seller/sandbox-override`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: "analytics", key: "revenueOverTime", value: revenueOverTime }),
      });
      onSaved?.(rows);
    } catch { /* ignore */ }
    setSaving(false);
    setEditing(false);
  };

  return (
    <div style={{ position: "relative" }}>
      <div onDoubleClick={() => setEditing(true)} style={{ cursor: "pointer" }} title="Double-click to edit chart data (sandbox)">
        {children}
      </div>

      {editing && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 500, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
          onClick={() => setEditing(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 16, padding: "24px", width: "100%", maxWidth: 600, maxHeight: "80vh", overflowY: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.25)" }}>
            <h3 style={{ margin: "0 0 4px", fontSize: "1rem", fontWeight: 700 }}>{label}</h3>
            <p style={{ margin: "0 0 16px", fontSize: "0.78rem", color: "#6b7280" }}>Edit the daily data points. Changes are saved to sandbox overrides.</p>

            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
                  <th style={{ textAlign: "left", padding: "6px 4px", fontWeight: 600 }}>Date</th>
                  <th style={{ textAlign: "right", padding: "6px 4px", fontWeight: 600 }}>Views</th>
                  <th style={{ textAlign: "right", padding: "6px 4px", fontWeight: 600 }}>Orders</th>
                  <th style={{ textAlign: "right", padding: "6px 4px", fontWeight: 600 }}>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.date} style={{ borderBottom: "1px solid #f3f4f6" }}>
                    <td style={{ padding: "4px" }}>
                      <input type="date" value={r.date} onChange={(e) => updateRow(i, "date", e.target.value)}
                        style={{ border: "1px solid #e5e7eb", borderRadius: 4, padding: "2px 6px", fontSize: "0.8rem", width: "100%" }} />
                    </td>
                    <td style={{ padding: "4px" }}>
                      <input type="text" inputMode="numeric" value={r.views ?? 0} onChange={(e) => updateRow(i, "views", e.target.value)}
                        style={{ border: "1px solid #e5e7eb", borderRadius: 4, padding: "2px 6px", fontSize: "0.8rem", width: 60, textAlign: "right" }} />
                    </td>
                    <td style={{ padding: "4px" }}>
                      <input type="text" inputMode="numeric" value={r.orders ?? 0} onChange={(e) => updateRow(i, "orders", e.target.value)}
                        style={{ border: "1px solid #e5e7eb", borderRadius: 4, padding: "2px 6px", fontSize: "0.8rem", width: 60, textAlign: "right" }} />
                    </td>
                    <td style={{ padding: "4px" }}>
                      <input type="text" inputMode="decimal" value={r.revenue ?? 0} onChange={(e) => updateRow(i, "revenue", e.target.value)}
                        style={{ border: "1px solid #e5e7eb", borderRadius: 4, padding: "2px 6px", fontSize: "0.8rem", width: 80, textAlign: "right" }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
              <button type="button" onClick={() => setRows((prev) => [...prev, { date: getNextDate(prev), views: Math.round(Math.random() * 200 + 50), orders: Math.round(Math.random() * 10 + 2), revenue: Math.round(Math.random() * 3000 + 1000) }])}
                style={{ padding: "6px 14px", borderRadius: 8, border: "1px solid #e5e7eb", background: "#fff", fontSize: "0.78rem", cursor: "pointer" }}>
                + Add Day
              </button>
              <div style={{ flex: 1 }} />
              <button type="button" onClick={() => setEditing(false)}
                style={{ padding: "6px 14px", borderRadius: 8, border: "1px solid #e5e7eb", background: "#fff", fontSize: "0.78rem", cursor: "pointer" }}>
                Cancel
              </button>
              <button type="button" onClick={save} disabled={saving}
                style={{ padding: "6px 18px", borderRadius: 8, border: "none", background: "#7c3aed", color: "#fff", fontSize: "0.78rem", fontWeight: 700, cursor: "pointer" }}>
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function generateDefaultDays(): DataPoint[] {
  const days: DataPoint[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push({
      date: d.toISOString().slice(0, 10),
      views: Math.round(Math.random() * 300 + 80),
      orders: Math.round(Math.random() * 12 + 3),
      revenue: Math.round(Math.random() * 4000 + 1500),
    });
  }
  return days;
}

function getNextDate(rows: DataPoint[]): string {
  if (rows.length === 0) return new Date().toISOString().slice(0, 10);
  const last = new Date(rows[rows.length - 1].date);
  last.setDate(last.getDate() + 1);
  return last.toISOString().slice(0, 10);
}
