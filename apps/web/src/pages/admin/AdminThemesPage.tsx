import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { authFetch } from "../../lib/api";
import { API_BASE as API } from "../../lib/api";

interface ThemeItem {
  id: string;
  name: string;
  description: string;
  isFree: boolean;
  priceZar: number;
  previewGradient: string;
  featuresJson: string;
  purchaseCount: number;
  totalRevenue: number;
}

export function AdminThemesPage() {
  const { user } = useAuth();
  const [themes, setThemes] = useState<ThemeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: "", description: "", isFree: true, priceZar: 0 });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const load = useCallback(() => {
    // Auth handled by authFetch cookies
    authFetch(`${API}/admin/themes`, {})
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setThemes(data.themes || []))
      .catch((err) => console.error("[AdminThemes] themes fetch failed:", err))
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const startEdit = (t: ThemeItem) => {
    setEditingId(t.id);
    setEditForm({ name: t.name, description: t.description, isFree: t.isFree, priceZar: t.priceZar });
    setMsg("");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setMsg("");
  };

  const saveEdit = async () => {
    if (!editingId) return;
    setSaving(true);
    setMsg("");
    try {
      const headers = { "Content-Type": "application/json" };
      const res = await authFetch(`${API}/admin/themes/${editingId}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({
          name: editForm.name,
          description: editForm.description,
          is_free: editForm.isFree ? 1 : 0,
          price_zar: editForm.priceZar,
        }),
      });
      if (res.ok) {
        setMsg("Theme updated.");
        setEditingId(null);
        load();
      } else {
        const data = await res.json().catch(() => ({}));
        setMsg(data.error || "Failed to update theme.");
      }
    } catch {
      setMsg("Error saving theme.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "4rem" }}>
        <div className="spinner" />
      </div>
    );
  }

  const freeThemes = themes.filter((t) => t.isFree);
  const paidThemes = themes.filter((t) => !t.isFree);
  const totalPurchases = paidThemes.reduce((sum, t) => sum + t.purchaseCount, 0);
  const totalRevenue = paidThemes.reduce((sum, t) => sum + t.totalRevenue, 0);

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto" }}>
      <div className="page-header">
        <h1>Theme Marketplace</h1>
        <p style={{ color: "var(--color-text-muted)", marginTop: 4 }}>Manage all {themes.length} themes — {freeThemes.length} free, {paidThemes.length} paid</p>
      </div>

      {msg && (
        <div style={{ background: msg.includes("updated") ? "rgba(16,185,129,0.1)" : "rgba(248,113,113,0.1)", color: msg.includes("updated") ? "#10b981" : "#f87171", padding: "0.75rem 1rem", borderRadius: 8, marginBottom: "1rem", border: `1px solid ${msg.includes("updated") ? "rgba(16,185,129,0.2)" : "rgba(248,113,113,0.2)"}` }}>
          {msg}
        </div>
      )}

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem", marginBottom: "2rem" }}>
        <div className="card" style={{ padding: "1.25rem" }}>
          <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", textTransform: "uppercase", fontWeight: 600 }}>Total Themes</div>
          <div style={{ fontSize: "1.75rem", fontWeight: 800, marginTop: 4 }}>{themes.length}</div>
        </div>
        <div className="card" style={{ padding: "1.25rem" }}>
          <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", textTransform: "uppercase", fontWeight: 600 }}>Theme Purchases</div>
          <div style={{ fontSize: "1.75rem", fontWeight: 800, marginTop: 4 }}>{totalPurchases}</div>
        </div>
        <div className="card" style={{ padding: "1.25rem" }}>
          <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", textTransform: "uppercase", fontWeight: 600 }}>Theme Revenue</div>
          <div style={{ fontSize: "1.75rem", fontWeight: 800, marginTop: 4, color: "var(--color-success)" }}>R{totalRevenue.toFixed(2)}</div>
        </div>
      </div>

      {/* Free Themes */}
      <h2 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: "1rem" }}>Free Themes ({freeThemes.length})</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "1rem", marginBottom: "2rem" }}>
        {freeThemes.map((t) => (
          <ThemeCard key={t.id} theme={t} editing={editingId === t.id} editForm={editForm} setEditForm={setEditForm} onEdit={() => startEdit(t)} onCancel={cancelEdit} onSave={saveEdit} saving={saving} />
        ))}
      </div>

      {/* Paid Themes */}
      <h2 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: "1rem" }}>Paid Themes ({paidThemes.length})</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "1rem", marginBottom: "2rem" }}>
        {paidThemes.map((t) => (
          <ThemeCard key={t.id} theme={t} editing={editingId === t.id} editForm={editForm} setEditForm={setEditForm} onEdit={() => startEdit(t)} onCancel={cancelEdit} onSave={saveEdit} saving={saving} />
        ))}
      </div>
    </div>
  );
}

function ThemeCard({ theme, editing, editForm, setEditForm, onEdit, onCancel, onSave, saving }: {
  theme: ThemeItem;
  editing: boolean;
  editForm: { name: string; description: string; isFree: boolean; priceZar: number };
  setEditForm: (f: { name: string; description: string; isFree: boolean; priceZar: number }) => void;
  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
  saving: boolean;
}) {
  const features = JSON.parse(theme.featuresJson || "[]") as string[];

  return (
    <div className="card" style={{ overflow: "hidden" }}>
      <div style={{ background: theme.previewGradient || "linear-gradient(135deg, #667eea, #764ba2)", height: 60, position: "relative" }}>
        <span style={{
          position: "absolute", top: 8, right: 8,
          background: theme.isFree ? "#10b981" : "#f59e0b",
          color: "#fff", fontSize: "0.65rem", fontWeight: 700,
          padding: "2px 8px", borderRadius: 8,
        }}>
          {theme.isFree ? "FREE" : `R${theme.priceZar}`}
        </span>
      </div>

      <div style={{ padding: "1rem" }}>
        {editing ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ fontSize: "0.7rem" }}>Name</label>
              <input className="form-input" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ fontSize: "0.7rem" }}>Description</label>
              <input className="form-input" value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
            </div>
            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
              <label style={{ fontSize: "0.75rem", display: "flex", alignItems: "center", gap: 4 }}>
                <input type="checkbox" checked={editForm.isFree} onChange={(e) => setEditForm({ ...editForm, isFree: e.target.checked })} />
                Free
              </label>
              {!editForm.isFree && (
                <input className="form-input" type="number" value={editForm.priceZar} onChange={(e) => setEditForm({ ...editForm, priceZar: parseFloat(e.target.value) || 0 })} style={{ width: 100 }} placeholder="Price (ZAR)" />
              )}
            </div>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.25rem" }}>
              <button className="btn btn-sm" onClick={onSave} disabled={saving}>{saving ? "Saving…" : "Save"}</button>
              <button className="btn-outline btn-sm" onClick={onCancel}>Cancel</button>
            </div>
          </div>
        ) : (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>{theme.name}</div>
                <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginTop: 2 }}>{theme.description}</div>
              </div>
              <button className="btn-ghost btn-sm" onClick={onEdit} style={{ fontSize: "0.7rem", whiteSpace: "nowrap" }}>Edit</button>
            </div>

            <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.75rem", fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
              <span>ID: <code style={{ background: "var(--color-bg)", padding: "1px 4px", borderRadius: 4, fontSize: "0.7rem" }}>{theme.id}</code></span>
              {!theme.isFree && <span>Purchases: <strong>{theme.purchaseCount}</strong></span>}
              {!theme.isFree && <span>Revenue: <strong style={{ color: "var(--color-success)" }}>R{theme.totalRevenue.toFixed(0)}</strong></span>}
            </div>

            {features.length > 0 && (
              <div style={{ marginTop: "0.5rem", display: "flex", flexWrap: "wrap", gap: "0.25rem" }}>
                {features.map((f) => (
                  <span key={f} style={{ background: "rgba(99,102,241,0.1)", color: "var(--color-primary)", fontSize: "0.65rem", padding: "2px 6px", borderRadius: 6 }}>
                    {f}
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
