import { useState, useEffect } from "react";
import { API_BASE, authFetch } from "../../lib/api";

interface Competition {
  id: string;
  title: string;
  description: string;
  prize_1st: number;
  prize_2nd: number;
  prize_3rd: number;
  currency: string;
  start_date: string;
  end_date: string;
  status: "draft" | "active" | "ended" | "awarded";
  winner_1st_id: string | null;
  winner_2nd_id: string | null;
  winner_3rd_id: string | null;
  created_at: string;
  entrant_count: number;
  qualified_count: number;
}

interface Entrant {
  id: string;
  name: string;
  email: string;
  store_slug: string;
  task_signup: boolean;
  task_design: boolean;
  task_website: boolean;
  task_share: boolean;
  task_referrals: boolean;
  task_product: boolean;
  qualified: boolean;
  entered_at: string;
}

interface Winner {
  sellerId: string;
  name: string;
  place: number;
  amount: number;
}

interface CompetitionForm {
  title: string;
  description: string;
  prize_1st: string;
  prize_2nd: string;
  prize_3rd: string;
  start_date: string;
  end_date: string;
}

const EMPTY_FORM: CompetitionForm = {
  title: "",
  description: "",
  prize_1st: "",
  prize_2nd: "",
  prize_3rd: "",
  start_date: "",
  end_date: "",
};

const STATUS_COLORS: Record<string, string> = {
  draft: "#6b7581",
  active: "#10b981",
  ended: "#f59e0b",
  awarded: "#7b2cbf",
};

const GOLD = "#FFD700";
const SILVER = "#C0C0C0";
const BRONZE = "#CD7F32";

export function AdminCompetitionsPage() {
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CompetitionForm>(EMPTY_FORM);
  const [message, setMessage] = useState("");

  // Entrants
  const [entrantsCompId, setEntrantsCompId] = useState<string | null>(null);
  const [entrants, setEntrants] = useState<Entrant[]>([]);
  const [entrantsLoading, setEntrantsLoading] = useState(false);

  // Winners
  const [winners, setWinners] = useState<Winner[]>([]);
  const [drawingId, setDrawingId] = useState<string | null>(null);

  // Manual winner selection
  const [selectingForId, setSelectingForId] = useState<string | null>(null);
  const [selectedWinners, setSelectedWinners] = useState<{ w1: string; w2: string; w3: string }>({ w1: "", w2: "", w3: "" });
  const [submittingSelection, setSubmittingSelection] = useState(false);

  useEffect(() => {
    fetchCompetitions();
  }, []);

  const fetchCompetitions = async () => {
    try {
      const res = await authFetch(`${API_BASE}/admin/competitions`);
      const data = await res.json();
      setCompetitions(data.competitions || []);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    try {
      const body = {
        title: form.title,
        description: form.description,
        prize_1st: Number(form.prize_1st),
        prize_2nd: Number(form.prize_2nd),
        prize_3rd: Number(form.prize_3rd),
        start_date: form.start_date,
        end_date: form.end_date,
      };
      const url = editingId
        ? `${API_BASE}/admin/competitions/${editingId}`
        : `${API_BASE}/admin/competitions`;
      const method = editingId ? "PUT" : "POST";
      const res = await authFetch(url, {
        method,
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to save competition");
      }
      setMessage(editingId ? "Competition updated successfully." : "Competition created successfully.");
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      fetchCompetitions();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed");
    }
  };

  const startEdit = (comp: Competition) => {
    setEditingId(comp.id);
    setForm({
      title: comp.title,
      description: comp.description,
      prize_1st: String(comp.prize_1st),
      prize_2nd: String(comp.prize_2nd),
      prize_3rd: String(comp.prize_3rd),
      start_date: comp.start_date ? comp.start_date.slice(0, 16) : "",
      end_date: comp.end_date ? comp.end_date.slice(0, 16) : "",
    });
    setShowForm(true);
    setMessage("");
  };

  const startCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
    setMessage("");
  };

  const loadEntrants = async (compId: string) => {
    if (entrantsCompId === compId) {
      setEntrantsCompId(null);
      return;
    }
    setEntrantsCompId(compId);
    setEntrantsLoading(true);
    try {
      const res = await authFetch(`${API_BASE}/admin/competitions/${compId}/entrants`);
      const data = await res.json();
      setEntrants(data.entrants || []);
    } catch {
      setEntrants([]);
    } finally {
      setEntrantsLoading(false);
    }
  };

  const drawWinners = async (compId: string) => {
    setDrawingId(compId);
    setWinners([]);
    try {
      const res = await authFetch(`${API_BASE}/admin/competitions/${compId}/draw`, {
        method: "POST",
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Draw failed");
      }
      const data = await res.json();
      setWinners(data.winners || []);
      fetchCompetitions();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Draw failed");
      setDrawingId(null);
    }
  };

  const openWinnerPicker = async (compId: string) => {
    setSelectingForId(compId);
    setSelectedWinners({ w1: "", w2: "", w3: "" });
    setMessage("");
    // Load entrants if not already loaded for this comp
    if (entrantsCompId !== compId) {
      setEntrantsCompId(compId);
      setEntrantsLoading(true);
      try {
        const res = await authFetch(`${API_BASE}/admin/competitions/${compId}/entrants`);
        const data = await res.json();
        setEntrants(data.entrants || []);
      } catch {
        setEntrants([]);
      } finally {
        setEntrantsLoading(false);
      }
    }
  };

  const cancelWinnerPicker = () => {
    setSelectingForId(null);
    setSelectedWinners({ w1: "", w2: "", w3: "" });
  };

  const submitSelectedWinners = async (compId: string) => {
    const { w1, w2, w3 } = selectedWinners;
    if (!w1 && !w2 && !w3) {
      setMessage("Pick at least one winner.");
      return;
    }
    const picked = [w1, w2, w3].filter(Boolean);
    if (new Set(picked).size !== picked.length) {
      setMessage("The same seller cannot win multiple places.");
      return;
    }
    setSubmittingSelection(true);
    try {
      const res = await authFetch(`${API_BASE}/admin/competitions/${compId}/select-winners`, {
        method: "POST",
        body: JSON.stringify({
          winner_1st_id: w1 || null,
          winner_2nd_id: w2 || null,
          winner_3rd_id: w3 || null,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to select winners");
      }
      const data = await res.json();
      setDrawingId(compId);
      setWinners(data.winners || []);
      setSelectingForId(null);
      setSelectedWinners({ w1: "", w2: "", w3: "" });
      fetchCompetitions();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to select winners");
    } finally {
      setSubmittingSelection(false);
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("en-ZA", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const taskCheck = (done: boolean) => (
    <span style={{ color: done ? "#10b981" : "#ef4444", fontWeight: 600 }}>
      {done ? "\u2713" : "\u2717"}
    </span>
  );

  const placeColor = (place: number) => {
    if (place === 1) return GOLD;
    if (place === 2) return SILVER;
    return BRONZE;
  };

  const placeLabel = (place: number) => {
    if (place === 1) return "1st";
    if (place === 2) return "2nd";
    return "3rd";
  };

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Competitions</h1>
        <p className="page-header__subtitle">Manage competitions, view entrants, and draw winners.</p>
      </div>

      {/* Message */}
      {message && (
        <div style={{
          padding: "12px 16px",
          marginBottom: "var(--space-4)",
          borderRadius: "var(--radius-md)",
          background: message.includes("success") ? "rgba(16,185,129,0.1)" : "rgba(239,68,68,0.1)",
          color: message.includes("success") ? "#10b981" : "#ef4444",
          fontSize: "0.85rem",
          fontWeight: 600,
        }}>
          {message}
        </div>
      )}

      {/* Create button */}
      <div style={{ marginBottom: "var(--space-4)" }}>
        <button type="button" className="btn" onClick={startCreate}>
          Create New Competition
        </button>
      </div>

      {/* Create / Edit Form */}
      {showForm && (
        <div className="card" style={{ padding: 24, marginBottom: "var(--space-6)" }}>
          <h3 style={{ margin: "0 0 16px 0", fontSize: "1.1rem" }}>
            {editingId ? "Edit Competition" : "Create Competition"}
          </h3>
          <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <label style={{ fontSize: "0.85rem", fontWeight: 600, display: "block", marginBottom: 4 }}>Title</label>
              <input
                type="text"
                className="form-input"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
                style={{ width: "100%" }}
              />
            </div>
            <div>
              <label style={{ fontSize: "0.85rem", fontWeight: 600, display: "block", marginBottom: 4 }}>Description</label>
              <textarea
                className="form-input"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={3}
                style={{ width: "100%", resize: "vertical" }}
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
              <div>
                <label style={{ fontSize: "0.85rem", fontWeight: 600, display: "block", marginBottom: 4, color: GOLD }}>
                  1st Prize (R)
                </label>
                <input
                  type="number"
                  className="form-input"
                  value={form.prize_1st}
                  onChange={(e) => setForm({ ...form, prize_1st: e.target.value })}
                  min="0"
                  step="0.01"
                  required
                  style={{ width: "100%" }}
                />
              </div>
              <div>
                <label style={{ fontSize: "0.85rem", fontWeight: 600, display: "block", marginBottom: 4, color: SILVER }}>
                  2nd Prize (R)
                </label>
                <input
                  type="number"
                  className="form-input"
                  value={form.prize_2nd}
                  onChange={(e) => setForm({ ...form, prize_2nd: e.target.value })}
                  min="0"
                  step="0.01"
                  required
                  style={{ width: "100%" }}
                />
              </div>
              <div>
                <label style={{ fontSize: "0.85rem", fontWeight: 600, display: "block", marginBottom: 4, color: BRONZE }}>
                  3rd Prize (R)
                </label>
                <input
                  type="number"
                  className="form-input"
                  value={form.prize_3rd}
                  onChange={(e) => setForm({ ...form, prize_3rd: e.target.value })}
                  min="0"
                  step="0.01"
                  required
                  style={{ width: "100%" }}
                />
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div>
                <label style={{ fontSize: "0.85rem", fontWeight: 600, display: "block", marginBottom: 4 }}>Start Date</label>
                <input
                  type="datetime-local"
                  className="form-input"
                  value={form.start_date}
                  onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                  required
                  style={{ width: "100%" }}
                />
              </div>
              <div>
                <label style={{ fontSize: "0.85rem", fontWeight: 600, display: "block", marginBottom: 4 }}>End Date</label>
                <input
                  type="datetime-local"
                  className="form-input"
                  value={form.end_date}
                  onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                  required
                  style={{ width: "100%" }}
                />
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="submit" className="btn">Save</button>
              <button
                type="button"
                className="btn-outline"
                onClick={() => { setShowForm(false); setEditingId(null); setForm(EMPTY_FORM); }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Competition List */}
      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
          <div className="spinner" />
        </div>
      ) : competitions.length === 0 ? (
        <div className="card" style={{ padding: "3rem", textAlign: "center", color: "var(--color-text-muted)" }}>
          No competitions found.
        </div>
      ) : (
        <div className="card" style={{ overflow: "auto" }}>
          <table className="order-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Status</th>
                <th style={{ textAlign: "center" }}>1st</th>
                <th style={{ textAlign: "center" }}>2nd</th>
                <th style={{ textAlign: "center" }}>3rd</th>
                <th>Start</th>
                <th>End</th>
                <th style={{ textAlign: "center" }}>Entrants</th>
                <th style={{ textAlign: "center" }}>Qualified</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {competitions.map((comp) => (
                <>
                  <tr key={comp.id}>
                    <td data-label="Title" style={{ fontWeight: 600, fontSize: "0.85rem" }}>{comp.title}</td>
                    <td data-label="Status">
                      <span style={{
                        display: "inline-block",
                        padding: "2px 10px",
                        borderRadius: 12,
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        color: "#fff",
                        background: STATUS_COLORS[comp.status] || "#6b7581",
                        textTransform: "capitalize",
                      }}>
                        {comp.status}
                      </span>
                    </td>
                    <td data-label="1st" style={{ textAlign: "center", fontWeight: 600, color: GOLD }}>
                      R{Number(comp.prize_1st).toFixed(0)}
                    </td>
                    <td data-label="2nd" style={{ textAlign: "center", fontWeight: 600, color: SILVER }}>
                      R{Number(comp.prize_2nd).toFixed(0)}
                    </td>
                    <td data-label="3rd" style={{ textAlign: "center", fontWeight: 600, color: BRONZE }}>
                      R{Number(comp.prize_3rd).toFixed(0)}
                    </td>
                    <td data-label="Start" style={{ fontSize: "0.82rem" }}>{formatDate(comp.start_date)}</td>
                    <td data-label="End" style={{ fontSize: "0.82rem" }}>{formatDate(comp.end_date)}</td>
                    <td data-label="Entrants" style={{ textAlign: "center" }}>{comp.entrant_count}</td>
                    <td data-label="Qualified" style={{ textAlign: "center" }}>{comp.qualified_count}</td>
                    <td>
                      <div style={{ display: "flex", gap: "var(--space-1)", flexWrap: "wrap", alignItems: "center" }}>
                        <button
                          type="button"
                          className="btn-sm btn-outline"
                          onClick={() => startEdit(comp)}
                          style={{ fontSize: "0.75rem" }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-sm btn-outline"
                          onClick={() => loadEntrants(comp.id)}
                          style={{ fontSize: "0.75rem" }}
                        >
                          {entrantsCompId === comp.id ? "Hide Entrants" : "View Entrants"}
                        </button>
                        {(comp.status === "ended" || comp.status === "active") && !comp.winner_1st_id && (
                          <>
                            <button
                              type="button"
                              className="btn-sm"
                              onClick={() => openWinnerPicker(comp.id)}
                              style={{
                                fontSize: "0.75rem",
                                background: "#10b981",
                                color: "#fff",
                                border: "none",
                              }}
                            >
                              Choose Winners
                            </button>
                            <button
                              type="button"
                              className="btn-sm"
                              onClick={() => drawWinners(comp.id)}
                              style={{
                                fontSize: "0.75rem",
                                background: "#7b2cbf",
                                color: "#fff",
                                border: "none",
                              }}
                            >
                              Random Draw
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>

                  {/* Manual Winner Picker */}
                  {selectingForId === comp.id && !comp.winner_1st_id && (
                    <tr key={`${comp.id}-picker`}>
                      <td colSpan={10} style={{ padding: "16px 20px", background: "rgba(16,185,129,0.06)", borderTop: "1px solid rgba(16,185,129,0.2)" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <strong style={{ fontSize: "0.9rem", color: "#065f46" }}>
                              Choose winners for "{comp.title}"
                            </strong>
                            <button
                              type="button"
                              onClick={cancelWinnerPicker}
                              style={{ background: "transparent", border: "none", cursor: "pointer", color: "#6b7581", fontSize: "1.2rem" }}
                              aria-label="Cancel"
                            >
                              ✕
                            </button>
                          </div>
                          {entrantsLoading ? (
                            <div style={{ padding: "1rem", textAlign: "center" }}><div className="spinner" /></div>
                          ) : entrants.length === 0 ? (
                            <div style={{ padding: "1rem", color: "#6b7581", fontSize: "0.85rem" }}>
                              No entrants available to choose from.
                            </div>
                          ) : (
                            <>
                              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
                                {([
                                  { key: "w1" as const, place: 1, prize: comp.prize_1st, label: "1st Place" },
                                  { key: "w2" as const, place: 2, prize: comp.prize_2nd, label: "2nd Place" },
                                  { key: "w3" as const, place: 3, prize: comp.prize_3rd, label: "3rd Place" },
                                ]).map(({ key, place, prize, label }) => (
                                  <div key={key} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                    <label style={{ fontSize: "0.78rem", fontWeight: 600, color: placeColor(place), display: "flex", justifyContent: "space-between" }}>
                                      <span>{label}</span>
                                      <span>R{Number(prize).toFixed(0)}</span>
                                    </label>
                                    <select
                                      value={selectedWinners[key]}
                                      onChange={(e) => setSelectedWinners((prev) => ({ ...prev, [key]: e.target.value }))}
                                      disabled={Number(prize) <= 0}
                                      style={{
                                        padding: "8px 10px",
                                        borderRadius: 6,
                                        border: "1px solid rgba(0,0,0,0.15)",
                                        fontSize: "0.85rem",
                                        background: Number(prize) <= 0 ? "rgba(0,0,0,0.04)" : "#fff",
                                      }}
                                    >
                                      <option value="">— Select an entrant —</option>
                                      {entrants.map((e) => (
                                        <option key={e.id} value={e.id}>
                                          {e.name || "(unnamed)"} · {e.email}{e.qualified ? " ✓" : ""}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                ))}
                              </div>
                              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
                                <button type="button" className="btn-sm btn-outline" onClick={cancelWinnerPicker} disabled={submittingSelection}>
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  className="btn-sm"
                                  onClick={() => submitSelectedWinners(comp.id)}
                                  disabled={submittingSelection}
                                  style={{ background: "#10b981", color: "#fff", border: "none", fontWeight: 600 }}
                                >
                                  {submittingSelection ? "Submitting…" : "Confirm & Pay Out Winners"}
                                </button>
                              </div>
                              <div style={{ fontSize: "0.72rem", color: "#6b7581", marginTop: 4 }}>
                                ✓ = qualified (completed all required tasks). You can pick unqualified entrants too if you want. Prizes are paid out immediately upon confirmation.
                              </div>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}

                  {/* Winner Display */}
                  {comp.winner_1st_id && (
                    <tr key={`${comp.id}-winners`}>
                      <td colSpan={10} style={{ padding: "12px 16px", background: "rgba(123,44,191,0.04)" }}>
                        <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
                          <span style={{ fontWeight: 600, fontSize: "0.85rem", color: "#7b2cbf" }}>Winners:</span>
                          {[
                            { id: comp.winner_1st_id, place: 1, prize: comp.prize_1st },
                            { id: comp.winner_2nd_id, place: 2, prize: comp.prize_2nd },
                            { id: comp.winner_3rd_id, place: 3, prize: comp.prize_3rd },
                          ]
                            .filter((w) => w.id)
                            .map((w) => (
                              <span
                                key={w.place}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 6,
                                  padding: "4px 12px",
                                  borderRadius: 16,
                                  fontSize: "0.82rem",
                                  fontWeight: 600,
                                  background: `${placeColor(w.place)}22`,
                                  border: `1px solid ${placeColor(w.place)}`,
                                  color: placeColor(w.place),
                                }}
                              >
                                {placeLabel(w.place)} — R{Number(w.prize).toFixed(0)}
                              </span>
                            ))}
                        </div>
                      </td>
                    </tr>
                  )}

                  {/* Entrants Table */}
                  {entrantsCompId === comp.id && (
                    <tr key={`${comp.id}-entrants`}>
                      <td colSpan={10} style={{ padding: 0 }}>
                        {entrantsLoading ? (
                          <div style={{ padding: "2rem", textAlign: "center" }}>
                            <div className="spinner" />
                          </div>
                        ) : entrants.length === 0 ? (
                          <div style={{ padding: "2rem", textAlign: "center", color: "var(--color-text-muted)", fontSize: "0.85rem" }}>
                            No entrants yet.
                          </div>
                        ) : (
                          <div style={{ overflow: "auto" }}>
                            <table className="order-table" style={{ margin: 0 }}>
                              <thead>
                                <tr style={{ background: "rgba(0,0,0,0.02)" }}>
                                  <th>Name</th>
                                  <th>Email</th>
                                  <th>Store</th>
                                  <th style={{ textAlign: "center" }}>Signup</th>
                                  <th style={{ textAlign: "center" }}>Design</th>
                                  <th style={{ textAlign: "center" }}>Website</th>
                                  <th style={{ textAlign: "center" }}>Share</th>
                                  <th style={{ textAlign: "center" }}>Referrals</th>
                                  <th style={{ textAlign: "center" }}>Product</th>
                                  <th style={{ textAlign: "center" }}>Qualified</th>
                                  <th>Entered</th>
                                </tr>
                              </thead>
                              <tbody>
                                {entrants.map((ent) => (
                                  <tr key={ent.id}>
                                    <td style={{ fontSize: "0.85rem", fontWeight: 600 }}>{ent.name}</td>
                                    <td style={{ fontSize: "0.82rem" }}>{ent.email}</td>
                                    <td style={{ fontSize: "0.82rem" }}>{ent.store_slug || "—"}</td>
                                    <td style={{ textAlign: "center" }}>{taskCheck(ent.task_signup)}</td>
                                    <td style={{ textAlign: "center" }}>{taskCheck(ent.task_design)}</td>
                                    <td style={{ textAlign: "center" }}>{taskCheck(ent.task_website)}</td>
                                    <td style={{ textAlign: "center" }}>{taskCheck(ent.task_share)}</td>
                                    <td style={{ textAlign: "center" }}>{taskCheck(ent.task_referrals)}</td>
                                    <td style={{ textAlign: "center" }}>{taskCheck(ent.task_product)}</td>
                                    <td style={{ textAlign: "center" }}>
                                      <span style={{
                                        display: "inline-block",
                                        padding: "2px 10px",
                                        borderRadius: 12,
                                        fontSize: "0.75rem",
                                        fontWeight: 600,
                                        color: "#fff",
                                        background: ent.qualified ? "#10b981" : "#6b7581",
                                      }}>
                                        {ent.qualified ? "Yes" : "No"}
                                      </span>
                                    </td>
                                    <td style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                                      {formatDate(ent.entered_at)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Draw Winners Celebration Modal */}
      {drawingId && winners.length > 0 && (
        <div style={{
          position: "fixed",
          inset: 0,
          zIndex: 1000,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}>
          <div
            style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)" }}
            onClick={() => { setDrawingId(null); setWinners([]); }}
          />
          <div style={{
            position: "relative",
            background: "var(--color-bg, white)",
            borderRadius: "var(--radius-lg)",
            padding: 32,
            maxWidth: 480,
            width: "90%",
            textAlign: "center",
            boxShadow: "0 16px 48px rgba(0,0,0,0.15)",
          }}>
            <h2 style={{ margin: "0 0 8px 0", fontSize: "1.4rem" }}>Winners Drawn!</h2>
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", marginBottom: 24 }}>
              Congratulations to the winners!
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {winners.map((w) => (
                <div
                  key={w.place}
                  style={{
                    padding: "16px 20px",
                    borderRadius: 12,
                    background: `${placeColor(w.place)}15`,
                    border: `2px solid ${placeColor(w.place)}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span style={{
                      width: 36,
                      height: 36,
                      borderRadius: "50%",
                      background: placeColor(w.place),
                      color: "#fff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 700,
                      fontSize: "0.85rem",
                    }}>
                      {placeLabel(w.place)}
                    </span>
                    <span style={{ fontWeight: 600, fontSize: "0.95rem" }}>{w.name}</span>
                  </div>
                  <span style={{ fontWeight: 700, fontSize: "1.1rem", color: placeColor(w.place) }}>
                    R{Number(w.amount).toFixed(0)}
                  </span>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="btn"
              onClick={() => { setDrawingId(null); setWinners([]); }}
              style={{ marginTop: 24 }}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
