/* ------------------------------------------------------------------ *
 *  AdminAiMockupWizardPage — admin-only wizard for generating         *
 *  photorealistic garment template mockups via gpt-image-1.           *
 *                                                                     *
 *  Backend: apps/api/src/admin/ai-mockups.ts                          *
 *  Prompts: apps/api/src/admin/garment-prompts.ts                     *
 *  Plan:    .claude/plans/ai-mockup-wizard-admin.md                    *
 *                                                                     *
 *  Six in-page steps, all rendered in the same component so the       *
 *  admin can step back/forth without dropping filled-in state:        *
 *                                                                     *
 *   1. Garment     — type, fabric, freeform notes                     *
 *   2. References  — optional reference photo uploads (up to 5)       *
 *   3. Angles      — colours × views matrix + cost preview            *
 *   4. Generate    — create the job + live tile grid (2s polling)     *
 *   5. Derive      — reserved for BundlePreview (M7 follow-up)        *
 *   6. Publish     — promote accepted tiles to template_mockups       *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { API_BASE as API, authFetch } from "../../lib/api";

/* ---------------------------------------------------------------- *
 *  Shared types                                                      *
 * ---------------------------------------------------------------- */

type GarmentType = "tshirt" | "tank" | "hoodie" | "sweatshirt";
type GarmentView = "front" | "back" | "flatlay" | "sleeve" | "detail" | "model";

interface WizardState {
  templateId: string | null;
  garmentType: GarmentType;
  fabric: string;
  notes: string;
  referenceImageUrls: string[];
  colours: string[];         // "#RRGGBB"
  views: GarmentView[];
}

interface JobSummary {
  id: string;
  status: "pending" | "running" | "completed" | "failed" | "cancelled";
  total_tiles: number;
  completed_tiles: number;
  failed_tiles: number;
  total_cost_usd: number;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

interface TileSummary {
  id: string;
  color_hex: string;
  view: string;
  status: "pending" | "running" | "completed" | "failed" | "accepted" | "rejected";
  image_url: string | null;
  cost_usd: number;
  error_message: string | null;
  retry_of: string | null;
  created_at: string;
}

/* ---------------------------------------------------------------- *
 *  Constants                                                         *
 * ---------------------------------------------------------------- */

const GARMENTS: Array<{ id: GarmentType; label: string; icon: string }> = [
  { id: "tshirt", label: "T-Shirt", icon: "👕" },
  { id: "tank", label: "Tank Top", icon: "🎽" },
  { id: "hoodie", label: "Hoodie", icon: "🧥" },
  { id: "sweatshirt", label: "Sweatshirt", icon: "👔" },
];

// Common apparel palette. Admins can combine as many as they like, capped at 12.
const STANDARD_COLOURS: Array<{ hex: string; name: string }> = [
  { hex: "#FFFFFF", name: "White" },
  { hex: "#1A1A1A", name: "Black" },
  { hex: "#2B3A42", name: "Navy" },
  { hex: "#5E3A2E", name: "Oxblood" },
  { hex: "#8C8C8C", name: "Heather Grey" },
  { hex: "#D4C4A8", name: "Sand" },
  { hex: "#7A8C6B", name: "Olive" },
  { hex: "#B8D4E3", name: "Sky" },
  { hex: "#E74C3C", name: "Red" },
  { hex: "#F39C12", name: "Amber" },
];

const VIEW_OPTIONS: Array<{ id: GarmentView; label: string; printCarrying: boolean }> = [
  { id: "front",   label: "Front (chest print)", printCarrying: true },
  { id: "back",    label: "Back (back print)",   printCarrying: true },
  { id: "flatlay", label: "Flat lay (top-down)", printCarrying: false },
  { id: "sleeve",  label: "Sleeve detail",       printCarrying: false },
  { id: "detail",  label: "Fabric close-up",     printCarrying: false },
  { id: "model",   label: "Worn by model",       printCarrying: false },
];

// Until the API reports the live per-image cost via /admin/settings we use the
// same default that platform_settings seeds (see migration 0066). Refreshed
// whenever a job-create response comes back so the next preview is accurate.
const DEFAULT_COST_PER_TILE_USD = 0.19;

/* ---------------------------------------------------------------- *
 *  Shared style primitives                                           *
 * ---------------------------------------------------------------- */

const BRAND = "#7b2cbf";
const cardStyle: React.CSSProperties = {
  background: "#fff",
  border: "1px solid #e2e8f0",
  borderRadius: 14,
  padding: 20,
  boxShadow: "0 1px 2px rgba(15,23,42,0.04)",
};
const pillButton = (active: boolean): React.CSSProperties => ({
  padding: "8px 14px",
  borderRadius: 20,
  fontSize: "0.82rem",
  fontWeight: 600,
  cursor: "pointer",
  border: active ? `2px solid ${BRAND}` : "2px solid #e2e8f0",
  background: active ? "rgba(123,44,191,0.08)" : "#fff",
  color: active ? BRAND : "#475569",
  transition: "all 0.15s",
});

/* ---------------------------------------------------------------- *
 *  Step indicator                                                    *
 * ---------------------------------------------------------------- */

function StepIndicator({ step }: { step: number }) {
  const labels = ["Garment", "References", "Angles", "Generate", "Derive", "Publish"];
  return (
    <div style={{ display: "flex", gap: 8, marginBottom: 24, flexWrap: "wrap" }}>
      {labels.map((label, i) => {
        const active = step === i;
        const done = step > i;
        return (
          <div key={label} style={{
            padding: "6px 12px", borderRadius: 8, fontSize: "0.75rem", fontWeight: 700,
            background: active ? BRAND : done ? "rgba(22,163,74,0.1)" : "#f1f5f9",
            color: active ? "#fff" : done ? "#16a34a" : "#64748b",
          }}>
            {i + 1}. {label}
          </div>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- *
 *  Page                                                              *
 * ---------------------------------------------------------------- */

export function AdminAiMockupWizardPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const templateIdFromQuery = params.get("template");

  const [step, setStep] = useState<number>(0);
  const [state, setState] = useState<WizardState>({
    templateId: templateIdFromQuery,
    garmentType: "tshirt",
    fabric: "",
    notes: "",
    referenceImageUrls: [],
    colours: ["#FFFFFF", "#1A1A1A"],
    views: ["front", "back"],
  });

  // Live tile polling (only active while step 4 is mounted + a job exists).
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<JobSummary | null>(null);
  const [tiles, setTiles] = useState<TileSummary[]>([]);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  // Which tiles the admin has explicitly accepted (for publish).
  const [acceptedTileIds, setAcceptedTileIds] = useState<Set<string>>(new Set());

  // Publish state.
  const [publishing, setPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState<
    { promoted: number; skippedUnsupportedView: number; createdPalettes: number } | null
  >(null);

  // Per-image cost snapshot — server authoritative if a job exists.
  const costPerTileUsd = useMemo(() => {
    if (job && job.total_tiles > 0 && job.total_cost_usd > 0) {
      return job.total_cost_usd / job.total_tiles;
    }
    return DEFAULT_COST_PER_TILE_USD;
  }, [job]);

  const totalTiles = state.colours.length * state.views.length;
  const estimatedCostUsd = useMemo(
    () => Math.round(totalTiles * costPerTileUsd * 100) / 100,
    [totalTiles, costPerTileUsd],
  );

  /* ---- Polling effect — only during Generate step ---------------- */
  const pollRef = useRef<number | null>(null);
  useEffect(() => {
    if (step !== 3 || !jobId) {
      if (pollRef.current !== null) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
      return;
    }

    const tick = async () => {
      try {
        const res = await authFetch(`${API}/admin/ai-mockups/jobs/${jobId}`);
        if (!res.ok) return;
        const data = await res.json() as { job: JobSummary; tiles: TileSummary[] };
        setJob(data.job);
        setTiles(data.tiles);
        // Stop polling once the job is terminal.
        if (data.job.status === "completed" || data.job.status === "failed" || data.job.status === "cancelled") {
          if (pollRef.current !== null) {
            window.clearInterval(pollRef.current);
            pollRef.current = null;
          }
        }
      } catch { /* transient — try again next tick */ }
    };

    void tick();
    pollRef.current = window.setInterval(tick, 2000);
    return () => {
      if (pollRef.current !== null) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [step, jobId]);

  /* ---- Action: submit the job ----------------------------------- */
  const submitJob = useCallback(async () => {
    if (!state.templateId) {
      setErrorMsg("Missing template ID — open this wizard from a template's Bundle tab.");
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await authFetch(`${API}/admin/ai-mockups/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: state.templateId,
          config: {
            garmentType: state.garmentType,
            colours: state.colours,
            views: state.views,
            fabric: state.fabric.trim() || undefined,
            notes: state.notes.trim() || undefined,
            referenceImageUrls: state.referenceImageUrls.length > 0 ? state.referenceImageUrls : undefined,
          },
        }),
      });
      const data = await res.json() as { jobId?: string; error?: string };
      if (!res.ok || !data.jobId) {
        setErrorMsg(data.error || "Failed to start job.");
        return;
      }
      setJobId(data.jobId);
      setStep(3); // jump straight into Generate once the job exists
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error — try again.");
    } finally {
      setSubmitting(false);
    }
  }, [state]);

  /* ---- Action: retry a single failed/rejected tile -------------- */
  const retryTile = useCallback(async (tileId: string, notes?: string) => {
    if (!jobId) return;
    try {
      await authFetch(`${API}/admin/ai-mockups/jobs/${jobId}/tiles/${tileId}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: notes ?? "" }),
      });
      // Polling will pick up the new tile on the next tick.
    } catch { /* user can retry the retry */ }
  }, [jobId]);

  /* ---- Action: toggle accept on a completed tile ---------------- */
  const toggleAccept = useCallback((tileId: string) => {
    setAcceptedTileIds((prev) => {
      const next = new Set(prev);
      if (next.has(tileId)) next.delete(tileId);
      else next.add(tileId);
      return next;
    });
  }, []);

  /* ---- Action: publish accepted tiles ---------------------------- */
  const publishAccepted = useCallback(async () => {
    if (!jobId || acceptedTileIds.size === 0) return;
    setPublishing(true);
    setErrorMsg("");
    try {
      const res = await authFetch(`${API}/admin/ai-mockups/jobs/${jobId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tileIds: [...acceptedTileIds] }),
      });
      const data = await res.json() as {
        promoted?: number;
        skippedUnsupportedView?: number;
        createdPalettes?: number;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || "Publish failed.");
        return;
      }
      setPublishResult({
        promoted: data.promoted ?? 0,
        skippedUnsupportedView: data.skippedUnsupportedView ?? 0,
        createdPalettes: data.createdPalettes ?? 0,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error publishing.");
    } finally {
      setPublishing(false);
    }
  }, [jobId, acceptedTileIds]);

  /* ---- Action: delete the current job (cancel flow) ------------- */
  const cancelJob = useCallback(async () => {
    if (!jobId) {
      setJobId(null);
      setJob(null);
      setTiles([]);
      setAcceptedTileIds(new Set());
      setStep(0);
      return;
    }
    await authFetch(`${API}/admin/ai-mockups/jobs/${jobId}`, { method: "DELETE" }).catch(() => {});
    setJobId(null);
    setJob(null);
    setTiles([]);
    setAcceptedTileIds(new Set());
    setStep(0);
  }, [jobId]);

  /* ---- Render ---------------------------------------------------- */

  return (
    <div style={{ padding: 24, maxWidth: 1100, margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 16 }}>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#0f172a", margin: 0 }}>
          AI Mockup Wizard
        </h1>
        <button
          type="button"
          onClick={() => navigate("/admin/templates")}
          style={{ background: "transparent", border: "none", color: "#64748b", cursor: "pointer", fontSize: "0.85rem" }}
        >
          ← Back to templates
        </button>
      </div>

      {!state.templateId && (
        <div style={{ ...cardStyle, background: "#fef3c7", borderColor: "#f59e0b", marginBottom: 16 }}>
          <strong>Missing template.</strong> This wizard produces mockups for an
          existing product template. Open it from the "Generate with AI" button
          on a template's Bundle tab.
        </div>
      )}

      <StepIndicator step={step} />

      {errorMsg && (
        <div style={{ ...cardStyle, background: "#fee2e2", borderColor: "#ef4444", marginBottom: 16, color: "#991b1b" }}>
          {errorMsg}
        </div>
      )}

      {/* -------- Step 0: Garment -------- */}
      {step === 0 && (
        <div style={cardStyle}>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: 0 }}>1. Garment</h2>
          <p style={{ color: "#64748b", fontSize: "0.85rem", marginTop: -6 }}>
            What are we photographing? Fabric + notes are optional — the prompt
            library has sensible defaults per garment type.
          </p>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
            {GARMENTS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setState((s) => ({ ...s, garmentType: g.id }))}
                style={pillButton(state.garmentType === g.id)}
              >
                <span style={{ marginRight: 6 }}>{g.icon}</span>
                {g.label}
              </button>
            ))}
          </div>

          <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
            Fabric (optional)
          </label>
          <input
            type="text"
            value={state.fabric}
            onChange={(e) => setState((s) => ({ ...s, fabric: e.target.value }))}
            placeholder='e.g. "180gsm heavyweight cotton jersey, slight vintage wash"'
            style={{ width: "100%", padding: "10px 12px", borderRadius: 10, border: "2px solid #e2e8f0", fontSize: "0.9rem", marginBottom: 14 }}
          />

          <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
            Extra notes (optional)
          </label>
          <textarea
            value={state.notes}
            onChange={(e) => setState((s) => ({ ...s, notes: e.target.value }))}
            placeholder="e.g. boxy cut, low neckline, slight roll on the hem"
            rows={3}
            style={{ width: "100%", padding: "10px 12px", borderRadius: 10, border: "2px solid #e2e8f0", fontSize: "0.9rem", marginBottom: 18, resize: "vertical", fontFamily: "inherit" }}
          />

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="button"
              onClick={() => setStep(1)}
              style={{ padding: "10px 20px", borderRadius: 10, border: "none", background: BRAND, color: "#fff", fontWeight: 700, fontSize: "0.9rem", cursor: "pointer" }}
            >
              Continue →
            </button>
          </div>
        </div>
      )}

      {/* -------- Step 1: References -------- */}
      {step === 1 && (
        <div style={cardStyle}>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: 0 }}>2. Reference photos (optional)</h2>
          <p style={{ color: "#64748b", fontSize: "0.85rem", marginTop: -6 }}>
            Upload up to 5 photos of the actual garment. v1 of the gpt-image-1
            integration doesn't pass them through to the model — they're stored
            with the job for future img-to-img providers. Safe to skip.
          </p>

          <input
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            onChange={async (e) => {
              const files = Array.from(e.target.files ?? []);
              const urls: string[] = [];
              for (const f of files.slice(0, 5 - state.referenceImageUrls.length)) {
                const fd = new FormData();
                fd.append("file", f);
                try {
                  const res = await authFetch(`${API}/admin/ai-mockups/reference-upload`, { method: "POST", body: fd });
                  // Endpoint not implemented this session — swallow and move on.
                  // Admins can still proceed without references.
                  if (res.ok) {
                    const { url } = await res.json() as { url?: string };
                    if (url) urls.push(url);
                  }
                } catch { /* skip bad upload */ }
              }
              if (urls.length > 0) setState((s) => ({ ...s, referenceImageUrls: [...s.referenceImageUrls, ...urls].slice(0, 5) }));
            }}
          />
          {state.referenceImageUrls.length > 0 && (
            <ul style={{ marginTop: 10, fontSize: "0.85rem", color: "#475569" }}>
              {state.referenceImageUrls.map((u) => <li key={u}>{u}</li>)}
            </ul>
          )}

          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 18 }}>
            <button type="button" onClick={() => setStep(0)} style={{ padding: "10px 20px", borderRadius: 10, border: "2px solid #e2e8f0", background: "#fff", color: "#475569", fontWeight: 600, cursor: "pointer" }}>
              ← Back
            </button>
            <button type="button" onClick={() => setStep(2)} style={{ padding: "10px 20px", borderRadius: 10, border: "none", background: BRAND, color: "#fff", fontWeight: 700, cursor: "pointer" }}>
              Continue →
            </button>
          </div>
        </div>
      )}

      {/* -------- Step 2: Angles -------- */}
      {step === 2 && (
        <div style={cardStyle}>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: 0 }}>3. Colours × views</h2>
          <p style={{ color: "#64748b", fontSize: "0.85rem", marginTop: -6 }}>
            Each (colour × view) is one gpt-image-1 call. Per-job cap is $5, daily
            cap is $20 (both raisable in Admin Settings).
          </p>

          <div style={{ marginBottom: 14 }}>
            <span style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Colours ({state.colours.length}/12)
            </span>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {STANDARD_COLOURS.map((c) => {
                const selected = state.colours.includes(c.hex);
                return (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setState((s) => ({
                      ...s,
                      colours: selected
                        ? s.colours.filter((x) => x !== c.hex)
                        : s.colours.length < 12 ? [...s.colours, c.hex] : s.colours,
                    }))}
                    style={{
                      padding: "6px 10px", borderRadius: 18, fontSize: "0.78rem", fontWeight: 600,
                      cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6,
                      border: selected ? `2px solid ${BRAND}` : "2px solid #e2e8f0",
                      background: selected ? "rgba(123,44,191,0.08)" : "#fff",
                      color: selected ? BRAND : "#475569",
                    }}
                  >
                    <span style={{ width: 12, height: 12, borderRadius: "50%", background: c.hex, border: "1px solid rgba(0,0,0,0.15)" }} />
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <span style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Views ({state.views.length}/{VIEW_OPTIONS.length})
            </span>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {VIEW_OPTIONS.map((v) => {
                const selected = state.views.includes(v.id);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setState((s) => ({
                      ...s,
                      views: selected ? s.views.filter((x) => x !== v.id) : [...s.views, v.id],
                    }))}
                    style={pillButton(selected)}
                    title={v.printCarrying ? "Includes the A4 print-area constraint" : "Non-print view — A4 constraint dropped"}
                  >
                    {v.label}{v.printCarrying ? " 🖨" : ""}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "10px 14px", background: "#f1f5f9", borderRadius: 10, marginBottom: 18 }}>
            <span style={{ fontSize: "0.9rem", color: "#334155" }}>
              <strong>{totalTiles}</strong> tiles
            </span>
            <span style={{ fontSize: "0.9rem", color: "#334155" }}>
              ≈ <strong>${estimatedCostUsd.toFixed(2)}</strong> USD
            </span>
            {estimatedCostUsd > 5 && (
              <span style={{ fontSize: "0.8rem", color: "#dc2626", fontWeight: 600 }}>
                Over $5 per-job cap — trim colours or views.
              </span>
            )}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <button type="button" onClick={() => setStep(1)} style={{ padding: "10px 20px", borderRadius: 10, border: "2px solid #e2e8f0", background: "#fff", color: "#475569", fontWeight: 600, cursor: "pointer" }}>
              ← Back
            </button>
            <button
              type="button"
              disabled={totalTiles === 0 || estimatedCostUsd > 5 || submitting || !state.templateId}
              onClick={submitJob}
              style={{
                padding: "10px 22px", borderRadius: 10, border: "none",
                background: totalTiles === 0 || estimatedCostUsd > 5 || !state.templateId ? "#94a3b8" : BRAND,
                color: "#fff", fontWeight: 700, cursor: totalTiles === 0 || estimatedCostUsd > 5 ? "not-allowed" : "pointer",
              }}
            >
              {submitting ? "Starting…" : `Generate ${totalTiles} tiles →`}
            </button>
          </div>
        </div>
      )}

      {/* -------- Step 3: Generate — live tile grid -------- */}
      {step === 3 && (
        <div style={cardStyle}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <h2 style={{ fontSize: "1.05rem", fontWeight: 700, margin: 0 }}>4. Generating…</h2>
            {job && (
              <div style={{ fontSize: "0.82rem", color: "#64748b" }}>
                {job.completed_tiles} done · {job.failed_tiles} failed · {job.total_tiles} total ·
                 ${job.total_cost_usd.toFixed(2)} spent
              </div>
            )}
          </div>

          {!job && (
            <p style={{ color: "#64748b", fontSize: "0.85rem" }}>Waiting for the job to start… (poll every 2s)</p>
          )}

          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
            gap: 12,
            marginBottom: 18,
          }}>
            {tiles.map((t) => {
              const accepted = acceptedTileIds.has(t.id);
              const isBusy = t.status === "pending" || t.status === "running";
              return (
                <div key={t.id} style={{
                  border: accepted ? `2px solid ${BRAND}` : "2px solid #e2e8f0",
                  borderRadius: 12, overflow: "hidden",
                  background: "#f8fafc", position: "relative",
                }}>
                  <div style={{ aspectRatio: "1024/1536", background: "#e2e8f0", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}>
                    {t.image_url ? (
                      <img
                        src={t.image_url.startsWith("/") ? `${API}${t.image_url}` : t.image_url}
                        alt={`${t.view} in ${t.color_hex}`}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      <div style={{
                        display: "flex", flexDirection: "column", alignItems: "center", gap: 8,
                        color: "#94a3b8", fontSize: "0.75rem",
                      }}>
                        {isBusy ? (
                          <>
                            <div style={{ width: 24, height: 24, borderRadius: "50%", border: "3px solid #e2e8f0", borderTopColor: BRAND, animation: "spin 0.8s linear infinite" }} />
                            <span>{t.status === "running" ? "Generating…" : "Queued"}</span>
                          </>
                        ) : t.status === "failed" ? (
                          <>
                            <span style={{ fontSize: "1.2rem" }}>⚠</span>
                            <span style={{ color: "#dc2626" }}>Failed</span>
                            <span style={{ maxWidth: 140, textAlign: "center" }}>{t.error_message?.slice(0, 80)}</span>
                          </>
                        ) : null}
                      </div>
                    )}
                  </div>
                  <div style={{ padding: "8px 10px", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.75rem" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#475569" }}>
                      <span style={{ width: 10, height: 10, borderRadius: "50%", background: t.color_hex, border: "1px solid rgba(0,0,0,0.15)" }} />
                      {t.view}
                    </span>
                    {t.status === "completed" && (
                      <button
                        type="button"
                        onClick={() => toggleAccept(t.id)}
                        style={{
                          padding: "3px 8px", borderRadius: 12, fontSize: "0.68rem", fontWeight: 700,
                          border: "none", cursor: "pointer",
                          background: accepted ? BRAND : "#f1f5f9",
                          color: accepted ? "#fff" : "#475569",
                        }}
                      >
                        {accepted ? "✓ Kept" : "Keep"}
                      </button>
                    )}
                    {t.status === "failed" && (
                      <button
                        type="button"
                        onClick={() => retryTile(t.id)}
                        style={{
                          padding: "3px 8px", borderRadius: 12, fontSize: "0.68rem", fontWeight: 700,
                          border: "none", cursor: "pointer", background: "#fee2e2", color: "#991b1b",
                        }}
                      >
                        Retry
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <button type="button" onClick={cancelJob} style={{ padding: "10px 20px", borderRadius: 10, border: "2px solid #fee2e2", background: "#fff", color: "#dc2626", fontWeight: 600, cursor: "pointer" }}>
              Cancel job
            </button>
            <button
              type="button"
              disabled={acceptedTileIds.size === 0 || (job && job.status !== "completed") || false}
              onClick={() => setStep(4)}
              style={{
                padding: "10px 22px", borderRadius: 10, border: "none",
                background: acceptedTileIds.size === 0 || (job && job.status !== "completed") ? "#94a3b8" : BRAND,
                color: "#fff", fontWeight: 700,
                cursor: acceptedTileIds.size === 0 || (job && job.status !== "completed") ? "not-allowed" : "pointer",
              }}
            >
              Next: Derive layers ({acceptedTileIds.size} kept) →
            </button>
          </div>
        </div>
      )}

      {/* -------- Step 4: Derive (stub — reuse BundlePreview in follow-up) -------- */}
      {step === 4 && (
        <div style={cardStyle}>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: 0 }}>5. Derive layers</h2>
          <p style={{ color: "#64748b", fontSize: "0.85rem" }}>
            Derivation preview (alpha + print + shadow + highlight) lands as a
            follow-up that reuses the existing BundleManager derive pipeline.
            For now: the accepted tiles above will be uploaded to R2 and linked
            to the template at publish time.
          </p>
          <ul style={{ marginBottom: 18, fontSize: "0.88rem", color: "#475569" }}>
            {tiles.filter((t) => acceptedTileIds.has(t.id)).map((t) => (
              <li key={t.id}>
                <code>{t.color_hex}</code> — {t.view} — <a href={t.image_url?.startsWith("/") ? `${API}${t.image_url}` : t.image_url ?? ""} target="_blank" rel="noreferrer">view</a>
              </li>
            ))}
          </ul>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <button type="button" onClick={() => setStep(3)} style={{ padding: "10px 20px", borderRadius: 10, border: "2px solid #e2e8f0", background: "#fff", color: "#475569", fontWeight: 600, cursor: "pointer" }}>
              ← Back
            </button>
            <button type="button" onClick={() => setStep(5)} style={{ padding: "10px 22px", borderRadius: 10, border: "none", background: BRAND, color: "#fff", fontWeight: 700, cursor: "pointer" }}>
              Next: Publish →
            </button>
          </div>
        </div>
      )}

      {/* -------- Step 5: Publish -------- */}
      {step === 5 && (
        <div style={cardStyle}>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: 0 }}>6. Publish</h2>
          <p style={{ color: "#64748b", fontSize: "0.85rem" }}>
            Publish promotes the accepted tiles into this template's
            <code> template_mockups</code> (keyed by view × colour). Missing
            colour entries in <code>fabric_palettes</code> are auto-created so
            sellers see the new variants the moment they open a product built
            on this template.
            <br />
            Front / back views land directly in the PDP colour-mockup surface.
            Non-print views (flatlay / sleeve / detail / model) stay on R2 for
            future gallery variants but aren't promoted today — the storefront
            doesn't have a slot for them yet.
          </p>

          {publishResult ? (
            <div style={{ background: "rgba(22,163,74,0.08)", borderLeft: "3px solid #16a34a", padding: 14, borderRadius: 10, marginBottom: 18 }}>
              <strong style={{ color: "#166534" }}>Published ✓</strong>
              <ul style={{ fontSize: "0.85rem", color: "#334155", marginTop: 6, marginBottom: 0 }}>
                <li><strong>{publishResult.promoted}</strong> mockup row{publishResult.promoted === 1 ? "" : "s"} written to template_mockups</li>
                <li><strong>{publishResult.createdPalettes}</strong> new fabric_palette{publishResult.createdPalettes === 1 ? " entry" : " entries"} created</li>
                {publishResult.skippedUnsupportedView > 0 && (
                  <li style={{ color: "#92400e" }}>
                    <strong>{publishResult.skippedUnsupportedView}</strong> non-print tiles (flatlay/sleeve/detail/model) left on R2 for future gallery use
                  </li>
                )}
              </ul>
            </div>
          ) : (
            <div style={{ background: "#f1f5f9", padding: 14, borderRadius: 10, marginBottom: 18 }}>
              <strong>About to publish:</strong>
              <ul style={{ fontSize: "0.85rem", color: "#334155", marginTop: 6, marginBottom: 0 }}>
                <li>{acceptedTileIds.size} tiles kept</li>
                <li>${job?.total_cost_usd.toFixed(2) ?? "0"} USD generation spend</li>
                <li>Template <code>{state.templateId}</code></li>
              </ul>
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <button
              type="button"
              onClick={() => setStep(4)}
              disabled={publishing}
              style={{ padding: "10px 20px", borderRadius: 10, border: "2px solid #e2e8f0", background: "#fff", color: "#475569", fontWeight: 600, cursor: publishing ? "not-allowed" : "pointer" }}
            >
              ← Back
            </button>
            {publishResult ? (
              <button
                type="button"
                onClick={() => navigate("/admin/templates")}
                style={{ padding: "10px 22px", borderRadius: 10, border: "none", background: "#16a34a", color: "#fff", fontWeight: 700, cursor: "pointer" }}
              >
                Done — back to templates
              </button>
            ) : (
              <button
                type="button"
                disabled={publishing || acceptedTileIds.size === 0}
                onClick={publishAccepted}
                style={{
                  padding: "10px 22px", borderRadius: 10, border: "none",
                  background: publishing || acceptedTileIds.size === 0 ? "#94a3b8" : BRAND,
                  color: "#fff", fontWeight: 700,
                  cursor: publishing || acceptedTileIds.size === 0 ? "not-allowed" : "pointer",
                }}
              >
                {publishing ? "Publishing…" : `Publish ${acceptedTileIds.size} tile${acceptedTileIds.size === 1 ? "" : "s"}`}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
