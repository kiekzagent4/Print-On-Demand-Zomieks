import React, { useState, useEffect } from "react";
import { API_BASE, authFetch } from "../../lib/api";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ModelConfig {
  id: string;
  provider: string;
  model: string;
  label: string;
  credits: number;
  quality: string;
  enabled: boolean;
  cost_usd: number;
}

interface CreditPack {
  id: string;
  name: string;
  credits: number;
  price_zar: number;
}

interface AiConfig {
  enabled: boolean;
  openai_api_key: string;
  anthropic_api_key: string;
  gemini_api_key: string;
  models: ModelConfig[];
  credit_packs: CreditPack[];
  free_monthly_credits_pro: number;
  max_prompt_length: number;
  usd_to_zar_rate: number;
  rate_limits?: {
    per_minute: number;
    daily_free: number;
    daily_pro: number;
  };
}

interface UsageRow {
  date: string;
  seller: string;
  model: string;
  credits: number;
  cost: number;
  status: string;
}

interface PeriodStats {
  generations: number;
  credits: number;
  costUsd: number;
}

interface UsageStats {
  allTime: PeriodStats;
  last7Days: PeriodStats;
  last30Days: PeriodStats;
  revenue: { totalRevenueZar: number; totalCostZar: number; profitZar: number };
  topModels: { modelId: string; modelLabel: string; usageCount: number }[];
  recentGenerations: UsageRow[];
}

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

const DEFAULT_MODELS: ModelConfig[] = [
  { id: "gpt-image-mini", provider: "openai", model: "gpt-image-1-mini", label: "Quick (Fast & Cheap)", credits: 1, quality: "medium", enabled: true, cost_usd: 0.015 },
  { id: "gpt-image-1", provider: "openai", model: "gpt-image-1", label: "Standard", credits: 3, quality: "medium", enabled: true, cost_usd: 0.07 },
  { id: "gpt-image-1-hd", provider: "openai", model: "gpt-image-1", label: "HD (Best Quality)", credits: 5, quality: "high", enabled: true, cost_usd: 0.167 },
  { id: "gpt-image-1.5", provider: "openai", model: "gpt-image-1.5", label: "Latest (GPT 1.5)", credits: 7, quality: "high", enabled: true, cost_usd: 0.20 },
  { id: "gemini-flash-image", provider: "gemini", model: "gemini-2.5-flash-preview-image-generation", label: "Gemini Flash (Fast)", credits: 1, quality: "medium", enabled: true, cost_usd: 0.039 },
  { id: "gemini-pro-image", provider: "gemini", model: "gemini-2.5-pro-preview-image-generation", label: "Gemini Pro (Best)", credits: 4, quality: "high", enabled: true, cost_usd: 0.134 },
  { id: "claude-haiku-svg", provider: "anthropic", model: "claude-haiku-4-5-20251001", label: "Claude Haiku (SVG Art)", credits: 1, quality: "svg", enabled: true, cost_usd: 0.01 },
  { id: "claude-sonnet-svg", provider: "anthropic", model: "claude-sonnet-4-6", label: "Claude Sonnet (SVG Art)", credits: 2, quality: "svg", enabled: true, cost_usd: 0.03 },
];

const DEFAULT_PACKS: CreditPack[] = [
  { id: "starter", name: "Starter", credits: 50, price_zar: 99 },
  { id: "popular", name: "Popular", credits: 150, price_zar: 249 },
  { id: "pro", name: "Pro Pack", credits: 500, price_zar: 699 },
  { id: "mega", name: "Mega Pack", credits: 1000, price_zar: 1199 },
];

const DEFAULT_CONFIG: AiConfig = {
  enabled: false,
  openai_api_key: "",
  anthropic_api_key: "",
  gemini_api_key: "",
  models: DEFAULT_MODELS,
  credit_packs: DEFAULT_PACKS,
  free_monthly_credits_pro: 200,
  max_prompt_length: 1000,
  usd_to_zar_rate: 16.3,
  rate_limits: { per_minute: 10, daily_free: 5, daily_pro: 100 },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Merge saved models with defaults so newly-added models always appear. */
function mergeModels(saved?: ModelConfig[]): ModelConfig[] {
  if (!saved || saved.length === 0) return DEFAULT_MODELS;
  const ids = new Set(saved.map((m) => m.id));
  const missing = DEFAULT_MODELS.filter((m) => !ids.has(m.id));
  return [...saved, ...missing];
}

function maskKey(key: string): string {
  if (!key) return "";
  if (key.length <= 8) return key.slice(0, 2) + "..." + key.slice(-2);
  return key.slice(0, 6) + "..." + key.slice(-6);
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function AdminAiSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [wizardStep, setWizardStep] = useState(1);
  const [config, setConfig] = useState<AiConfig>(DEFAULT_CONFIG);
  const [usage, setUsage] = useState<UsageStats | null>(null);
  const [showOpenaiKey, setShowOpenaiKey] = useState(false);
  const [showAnthropicKey, setShowAnthropicKey] = useState(false);
  const [editingKeys, setEditingKeys] = useState(false);
  const [dashSection, setDashSection] = useState<string | null>(null);

  const isConfigured = !!(config.openai_api_key || config.anthropic_api_key || config.gemini_api_key);

  // ---- Data fetching ----

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      setLoading(true);
      const res = await authFetch(`${API_BASE}/admin/ai/config`);
      if (res.ok) {
        const raw = await res.json();
        // API returns { config: {...} } — unwrap it
        const data: Partial<AiConfig> = raw.config ?? raw;
        setConfig({
          enabled: data.enabled ?? false,
          openai_api_key: data.openai_api_key ?? "",
          anthropic_api_key: data.anthropic_api_key ?? "",
          gemini_api_key: (data as Record<string, unknown>).gemini_api_key as string ?? "",
          models: mergeModels(data.models),
          credit_packs: data.credit_packs && data.credit_packs.length > 0 ? data.credit_packs : DEFAULT_PACKS,
          free_monthly_credits_pro: data.free_monthly_credits_pro ?? 200,
          max_prompt_length: data.max_prompt_length ?? 1000,
          usd_to_zar_rate: data.usd_to_zar_rate ?? 16.3,
          rate_limits: data.rate_limits ?? { per_minute: 10, daily_free: 5, daily_pro: 100 },
        });
      }
    } catch (err) {
      console.error("Failed to load AI config", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchUsage = async () => {
    try {
      const res = await authFetch(`${API_BASE}/admin/ai/usage`);
      if (res.ok) {
        const raw = await res.json();
        const mapPeriod = (p: Record<string, unknown>): PeriodStats => ({
          generations: Number(p?.totalGenerations || 0),
          credits: Number(p?.totalCreditsUsed || 0),
          costUsd: Number(p?.totalCostUsd || 0),
        });
        setUsage({
          allTime: mapPeriod(raw.allTime),
          last7Days: mapPeriod(raw.last7Days),
          last30Days: mapPeriod(raw.last30Days),
          revenue: {
            totalRevenueZar: Number(raw.revenue?.totalRevenueZar || 0),
            totalCostZar: Number(raw.revenue?.totalCostZar || 0),
            profitZar: Number(raw.revenue?.profitZar || 0),
          },
          topModels: (raw.topModels || []).map((m: Record<string, unknown>) => ({
            modelId: String(m.modelId || ""),
            modelLabel: String(m.modelLabel || ""),
            usageCount: Number(m.usageCount || 0),
          })),
          recentGenerations: (raw.recentGenerations || []).map((r: Record<string, unknown>) => ({
            date: String(r.createdAt || ""),
            seller: String(r.sellerId || ""),
            model: String(r.modelLabel || r.modelId || ""),
            credits: Number(r.creditsUsed || 0),
            cost: Number(r.costUsd || 0) * (config.usd_to_zar_rate || 16.3),
            status: String(r.status || ""),
          })),
        });
      }
    } catch (err) {
      console.error("Failed to load AI usage", err);
    }
  };

  useEffect(() => {
    if (isConfigured) fetchUsage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConfigured]);

  const saveConfig = async (overrides?: Partial<AiConfig>) => {
    setSaving(true);
    setMessage("");
    try {
      const body = { ...config, ...overrides };
      const res = await authFetch(`${API_BASE}/admin/ai/config`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: "Unknown error" }));
        throw new Error(errData.error || `Server error (${res.status})`);
      }
      setConfig(body as AiConfig);
      setMessage("Settings saved successfully.");
    } catch (err) {
      console.error("Failed to save AI config", err);
      setMessage(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  // ---- Loading state ----

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: 48 }}>
        <div className="spinner" />
      </div>
    );
  }

  // ---- Render router ----

  if (!isConfigured) {
    return renderWizard();
  }
  return renderDashboard();

  // ======================================================================
  // WIZARD MODE
  // ======================================================================

  function renderWizard() {
    return (
      <div style={{ maxWidth: 780, margin: "0 auto" }}>
        {renderStepIndicator()}
        <div style={{ marginTop: 32 }}>
          {wizardStep === 1 && renderStep1()}
          {wizardStep === 2 && renderStep2()}
          {wizardStep === 3 && renderStep3()}
          {wizardStep === 4 && renderStep4()}
        </div>
      </div>
    );
  }

  function renderStepIndicator() {
    const steps = ["Welcome", "API Keys", "Models", "Review"];
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 0 }}>
        {steps.map((label, i) => {
          const stepNum = i + 1;
          const isActive = stepNum === wizardStep;
          const isCompleted = stepNum < wizardStep;
          const bg = isCompleted ? "#22c55e" : isActive ? "#4f46e5" : "#d1d5db";
          const textColor = isCompleted || isActive ? "#fff" : "#6b7280";
          return (
            <React.Fragment key={label}>
              {i > 0 && (
                <div style={{ width: 48, height: 2, background: isCompleted ? "#22c55e" : "#d1d5db" }} />
              )}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                <div style={{
                  width: 36, height: 36, borderRadius: "50%", background: bg,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 14, fontWeight: 700, color: textColor,
                }}>
                  {isCompleted ? "\u2713" : stepNum}
                </div>
                <span style={{ fontSize: 12, fontWeight: 500, color: isActive ? "#4f46e5" : "#6b7280" }}>
                  {label}
                </span>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    );
  }

  // -- Step 1: Welcome ---------------------------------------------------

  function renderStep1() {
    return (
      <div style={cardStyle}>
        <h2 style={{ fontSize: 24, fontWeight: 700, color: "#111827", marginBottom: 8 }}>
          AI Image Generation Setup
        </h2>
        <p style={{ fontSize: 15, color: "#4b5563", lineHeight: 1.6, marginBottom: 20 }}>
          Allow your sellers to generate AI images directly in the design tool using OpenAI and Anthropic models.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <InfoCard
            title="Credit System"
            text="Sellers purchase credits to use AI generation. Pro plan subscribers get 200 free credits per month."
            accent="#4f46e5"
          />
          <InfoCard
            title="Profit Potential"
            text="You earn 80-92% profit on every AI generation"
            accent="#22c55e"
          />
        </div>

        <div style={{ marginTop: 28, textAlign: "right" }}>
          <button style={primaryBtnStyle} onClick={() => setWizardStep(2)}>
            Let's Get Started
          </button>
        </div>
      </div>
    );
  }

  // -- Step 2: API Keys --------------------------------------------------

  function renderStep2() {
    const hasKey = !!(config.openai_api_key || config.anthropic_api_key || config.gemini_api_key);
    return (
      <div style={cardStyle}>
        <h2 style={{ fontSize: 24, fontWeight: 700, color: "#111827", marginBottom: 8 }}>
          Connect AI Providers
        </h2>

        {/* OpenAI */}
        <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 20, marginBottom: 20 }}>
          <h3 style={{ fontSize: 18, fontWeight: 600, color: "#374151", marginBottom: 4 }}>
            OpenAI (Image Generation)
          </h3>
          <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 12 }}>
            Generates realistic images, photos, and detailed artwork. Required for Quick, Standard, HD, and Latest models.
          </p>
          <details style={{ marginBottom: 12 }}>
            <summary style={{ fontSize: 13, color: "#4f46e5", cursor: "pointer", fontWeight: 500 }}>
              How to get your key
            </summary>
            <ol style={{ fontSize: 13, color: "#4b5563", paddingLeft: 20, marginTop: 8, lineHeight: 1.8 }}>
              <li>Go to platform.openai.com</li>
              <li>Sign up or log in</li>
              <li>Go to API Keys section</li>
              <li>Click &quot;Create new secret key&quot;</li>
              <li>Copy the key and paste it below</li>
            </ol>
          </details>
          <label style={labelStyle}>OpenAI API Key</label>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              type={showOpenaiKey ? "text" : "password"}
              value={config.openai_api_key}
              onChange={(e) => setConfig({ ...config, openai_api_key: e.target.value })}
              placeholder="sk-..."
              style={{ ...inputStyle, flex: 1 }}
              autoComplete="new-password"
            />
            <button
              type="button"
              style={secondaryBtnStyle}
              onClick={() => setShowOpenaiKey((v) => !v)}
            >
              {showOpenaiKey ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        {/* Google Gemini */}
        <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 20, marginBottom: 20 }}>
          <h3 style={{ fontSize: 18, fontWeight: 600, color: "#374151", marginBottom: 4 }}>
            Google Gemini (Image Generation)
          </h3>
          <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 12 }}>
            Generates images using Google&apos;s Gemini models. Fast and cost-effective. Gemini Flash is included as a free-tier model.
          </p>
          <details style={{ marginBottom: 12 }}>
            <summary style={{ fontSize: 13, color: "#4f46e5", cursor: "pointer", fontWeight: 500 }}>
              How to get your key
            </summary>
            <ol style={{ fontSize: 13, color: "#4b5563", paddingLeft: 20, marginTop: 8, lineHeight: 1.8 }}>
              <li>Go to aistudio.google.com</li>
              <li>Sign in with your Google account</li>
              <li>Click &quot;Get API key&quot; in the left sidebar</li>
              <li>Click &quot;Create API key&quot;</li>
              <li>Copy the key and paste it below</li>
            </ol>
          </details>
          <label style={labelStyle}>Gemini API Key</label>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              type="password"
              value={config.gemini_api_key}
              onChange={(e) => setConfig({ ...config, gemini_api_key: e.target.value })}
              placeholder="AIza..."
              style={{ ...inputStyle, flex: 1 }}
              autoComplete="new-password"
            />
          </div>
        </div>

        {/* Anthropic */}
        <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 20, marginBottom: 20 }}>
          <h3 style={{ fontSize: 18, fontWeight: 600, color: "#374151", marginBottom: 4 }}>
            Anthropic (SVG Art Generation)
          </h3>
          <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 12 }}>
            Generates SVG vector art - perfect for logos, icons, patterns, and geometric designs. Uses Claude AI models.
          </p>
          <details style={{ marginBottom: 12 }}>
            <summary style={{ fontSize: 13, color: "#4f46e5", cursor: "pointer", fontWeight: 500 }}>
              How to get your key
            </summary>
            <ol style={{ fontSize: 13, color: "#4b5563", paddingLeft: 20, marginTop: 8, lineHeight: 1.8 }}>
              <li>Go to console.anthropic.com</li>
              <li>Sign up or log in</li>
              <li>Go to API Keys</li>
              <li>Click &quot;Create Key&quot;</li>
              <li>Copy the key and paste it below</li>
            </ol>
          </details>
          <label style={labelStyle}>Anthropic API Key</label>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              type={showAnthropicKey ? "text" : "password"}
              value={config.anthropic_api_key}
              onChange={(e) => setConfig({ ...config, anthropic_api_key: e.target.value })}
              placeholder="sk-ant-..."
              style={{ ...inputStyle, flex: 1 }}
              autoComplete="new-password"
            />
            <button
              type="button"
              style={secondaryBtnStyle}
              onClick={() => setShowAnthropicKey((v) => !v)}
            >
              {showAnthropicKey ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 20 }}>
          You can set up one, two, or all three providers. At least one is required.
        </p>

        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <button style={secondaryBtnStyle} onClick={() => setWizardStep(1)}>Back</button>
          <button style={primaryBtnStyle} onClick={() => setWizardStep(3)} disabled={!hasKey}>
            Next
          </button>
        </div>
      </div>
    );
  }

  // -- Step 3: Model Configuration ----------------------------------------

  function renderStep3() {
    return (
      <div style={cardStyle}>
        <h2 style={{ fontSize: 24, fontWeight: 700, color: "#111827", marginBottom: 8 }}>
          Configure AI Models
        </h2>
        <p style={{ fontSize: 14, color: "#4b5563", marginBottom: 20 }}>
          Choose which models to enable and how many credits each costs. More credits = more expensive model.
        </p>

        {renderModelTable(config.models, (models) => setConfig({ ...config, models }))}

        <p style={{ fontSize: 12, color: "#6b7280", marginTop: 16 }}>
          1 credit = R2.00 (based on Starter pack). Bulk purchases bring this down to R1.20/credit.
        </p>

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 24 }}>
          <button style={secondaryBtnStyle} onClick={() => setWizardStep(2)}>Back</button>
          <button style={primaryBtnStyle} onClick={() => setWizardStep(4)}>Next</button>
        </div>
      </div>
    );
  }

  // -- Step 4: Credit Packs & Review --------------------------------------

  function renderStep4() {
    const handleActivate = async () => {
      await saveConfig({ enabled: true });
      // re-fetch to flip to dashboard mode
      await fetchConfig();
    };

    return (
      <div style={cardStyle}>
        <h2 style={{ fontSize: 24, fontWeight: 700, color: "#111827", marginBottom: 8 }}>
          Credit Packs &amp; Final Review
        </h2>

        {renderPackTable(config.credit_packs, (packs) => setConfig({ ...config, credit_packs: packs }))}

        <div style={{ display: "flex", gap: 24, marginTop: 20, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <label style={labelStyle}>Pro Plan Monthly Credits</label>
            <input
              type="number"
              value={config.free_monthly_credits_pro}
              onChange={(e) => setConfig({ ...config, free_monthly_credits_pro: Number(e.target.value) })}
              style={inputStyle}
            />
          </div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <label style={labelStyle}>USD / ZAR Rate</label>
            <input
              type="number"
              step="0.01"
              value={config.usd_to_zar_rate}
              onChange={(e) => setConfig({ ...config, usd_to_zar_rate: Number(e.target.value) })}
              style={inputStyle}
            />
          </div>
        </div>

        <div style={{ display: "flex", gap: 24, marginTop: 20, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 140 }}>
            <label style={labelStyle}>Per-Minute Limit</label>
            <input type="number" min={1} value={config.rate_limits?.per_minute ?? 10}
              onChange={(e) => setConfig({ ...config, rate_limits: { ...config.rate_limits ?? { per_minute: 10, daily_free: 5, daily_pro: 100 }, per_minute: Number(e.target.value) } })}
              style={inputStyle} />
          </div>
          <div style={{ flex: 1, minWidth: 140 }}>
            <label style={labelStyle}>Daily Free Tier Limit</label>
            <input type="number" min={1} value={config.rate_limits?.daily_free ?? 5}
              onChange={(e) => setConfig({ ...config, rate_limits: { ...config.rate_limits ?? { per_minute: 10, daily_free: 5, daily_pro: 100 }, daily_free: Number(e.target.value) } })}
              style={inputStyle} />
          </div>
          <div style={{ flex: 1, minWidth: 140 }}>
            <label style={labelStyle}>Daily Pro Limit</label>
            <input type="number" min={1} value={config.rate_limits?.daily_pro ?? 100}
              onChange={(e) => setConfig({ ...config, rate_limits: { ...config.rate_limits ?? { per_minute: 10, daily_free: 5, daily_pro: 100 }, daily_pro: Number(e.target.value) } })}
              style={inputStyle} />
          </div>
        </div>

        <div style={{
          marginTop: 24, padding: 16, borderRadius: 10,
          background: "#f0fdf4", border: "1px solid #bbf7d0",
        }}>
          <p style={{ fontSize: 14, fontWeight: 600, color: "#166534", margin: 0 }}>
            Everything looks good! AI generation will be available to all sellers in the design tool.
          </p>
        </div>

        {message && <MessageBanner message={message} />}

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 24 }}>
          <button style={secondaryBtnStyle} onClick={() => setWizardStep(3)}>Back</button>
          <button style={primaryBtnStyle} onClick={handleActivate} disabled={saving}>
            {saving ? "Activating..." : "Activate AI Generation"}
          </button>
        </div>
      </div>
    );
  }

  // ======================================================================
  // DASHBOARD MODE
  // ======================================================================

  function renderDashboard() {
    return (
      <div style={{ maxWidth: 960, margin: "0 auto" }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 28 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <h1 style={{ fontSize: 24, fontWeight: 700, color: "#111827", margin: 0 }}>AI Image Generation</h1>
            <span style={{
              display: "inline-block", padding: "4px 12px", borderRadius: 20, fontSize: 12, fontWeight: 600,
              background: config.enabled ? "#dcfce7" : "#fee2e2",
              color: config.enabled ? "#166534" : "#991b1b",
            }}>
              {config.enabled ? "Active" : "Disabled"}
            </span>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", fontSize: 14, color: "#374151" }}>
            {config.enabled ? "Enabled" : "Disabled"}
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => saveConfig({ enabled: e.target.checked })}
              style={{
                appearance: "none", width: 44, height: 24, borderRadius: 12, cursor: "pointer",
                background: config.enabled ? "#4f46e5" : "#d1d5db", transition: "background 0.2s",
                position: "relative",
              }}
            />
          </label>
        </div>

        {message && <MessageBanner message={message} />}

        {/* Section 1: Usage Overview */}
        <SectionHeader title="Usage Overview" />
        {renderUsageOverview()}

        {/* Section 2: API Keys */}
        <SectionHeader title="API Keys" />
        {renderApiKeysSection()}

        {/* Section 3: Model Configuration */}
        <SectionHeader title="Model Configuration" />
        <div style={cardStyle}>
          {renderModelTable(config.models, (models) => setConfig({ ...config, models }))}
          <div style={{ marginTop: 16, textAlign: "right" }}>
            <button style={primaryBtnStyle} onClick={() => { setDashSection("models"); saveConfig(); }} disabled={saving}>
              {saving && dashSection === "models" ? "Saving..." : "Save Models"}
            </button>
          </div>
        </div>

        {/* Section 4: Credit Packs */}
        <SectionHeader title="Credit Packs" />
        <div style={cardStyle}>
          {renderPackTable(config.credit_packs, (packs) => setConfig({ ...config, credit_packs: packs }))}
          <div style={{ display: "flex", gap: 24, marginTop: 20, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <label style={labelStyle}>Pro Plan Monthly Credits</label>
              <input
                type="number"
                value={config.free_monthly_credits_pro}
                onChange={(e) => setConfig({ ...config, free_monthly_credits_pro: Number(e.target.value) })}
                style={inputStyle}
              />
            </div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <label style={labelStyle}>USD / ZAR Rate</label>
              <input
                type="number"
                step="0.01"
                value={config.usd_to_zar_rate}
                onChange={(e) => setConfig({ ...config, usd_to_zar_rate: Number(e.target.value) })}
                style={inputStyle}
              />
            </div>
          </div>
          <div style={{ display: "flex", gap: 24, marginTop: 20, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 140 }}>
              <label style={labelStyle}>Per-Minute Limit</label>
              <input type="number" min={1} value={config.rate_limits?.per_minute ?? 10}
                onChange={(e) => setConfig({ ...config, rate_limits: { ...config.rate_limits ?? { per_minute: 10, daily_free: 5, daily_pro: 100 }, per_minute: Number(e.target.value) } })}
                style={inputStyle} />
            </div>
            <div style={{ flex: 1, minWidth: 140 }}>
              <label style={labelStyle}>Daily Free Limit</label>
              <input type="number" min={1} value={config.rate_limits?.daily_free ?? 5}
                onChange={(e) => setConfig({ ...config, rate_limits: { ...config.rate_limits ?? { per_minute: 10, daily_free: 5, daily_pro: 100 }, daily_free: Number(e.target.value) } })}
                style={inputStyle} />
            </div>
            <div style={{ flex: 1, minWidth: 140 }}>
              <label style={labelStyle}>Daily Pro Limit</label>
              <input type="number" min={1} value={config.rate_limits?.daily_pro ?? 100}
                onChange={(e) => setConfig({ ...config, rate_limits: { ...config.rate_limits ?? { per_minute: 10, daily_free: 5, daily_pro: 100 }, daily_pro: Number(e.target.value) } })}
                style={inputStyle} />
            </div>
          </div>
          <div style={{ marginTop: 16, textAlign: "right" }}>
            <button style={primaryBtnStyle} onClick={() => { setDashSection("packs"); saveConfig(); }} disabled={saving}>
              {saving && dashSection === "packs" ? "Saving..." : "Save Packs"}
            </button>
          </div>
        </div>

        {/* Section 5: Recent Generations */}
        <SectionHeader title="Recent Generations" />
        {renderRecentGenerations()}
      </div>
    );
  }

  // -- Dashboard sub-sections ---------------------------------------------

  function renderUsageOverview() {
    if (!usage) {
      return (
        <div style={{ ...cardStyle, textAlign: "center", color: "#6b7280", fontSize: 14 }}>
          No usage data available yet.
        </div>
      );
    }

    const zarRate = config.usd_to_zar_rate || 16.3;
    const periods: Array<{ label: string; data: PeriodStats }> = [
      { label: "All Time", data: usage.allTime },
      { label: "Last 7 Days", data: usage.last7Days },
      { label: "Last 30 Days", data: usage.last30Days },
    ];

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {/* Revenue summary */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
          <StatCard label="Total Revenue" value={`R${usage.revenue.totalRevenueZar.toFixed(2)}`} />
          <StatCard label="Total Cost" value={`R${usage.revenue.totalCostZar.toFixed(2)}`} />
          <StatCard label="Profit" value={`R${usage.revenue.profitZar.toFixed(2)}`} />
        </div>

        {periods.map((p) => (
          <div key={p.label}>
            <h4 style={{ fontSize: 13, fontWeight: 600, color: "#6b7280", marginBottom: 8, textTransform: "uppercase", letterSpacing: 0.5 }}>
              {p.label}
            </h4>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
              <StatCard label="Generations" value={String(p.data.generations)} />
              <StatCard label="Credits Used" value={String(p.data.credits)} />
              <StatCard label="Cost (ZAR)" value={`R${(p.data.costUsd * zarRate).toFixed(2)}`} />
            </div>
          </div>
        ))}

        {/* Top Models */}
        {usage.topModels && usage.topModels.length > 0 && (
          <div style={cardStyle}>
            <h4 style={{ fontSize: 14, fontWeight: 600, color: "#374151", marginBottom: 12 }}>Top Models by Usage</h4>
            {(() => {
              const max = Math.max(...usage.topModels.map((m) => m.usageCount), 1);
              return usage.topModels.map((m) => (
                <div key={m.modelId} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
                  <span style={{ fontSize: 13, color: "#374151", width: 160, flexShrink: 0 }}>{m.modelLabel || m.modelId}</span>
                  <div style={{ flex: 1, background: "#f3f4f6", borderRadius: 4, height: 20, overflow: "hidden" }}>
                    <div style={{
                      width: `${(m.usageCount / max) * 100}%`, height: "100%",
                      background: "linear-gradient(90deg, #4f46e5, #7c3aed)", borderRadius: 4,
                    }} />
                  </div>
                  <span style={{ fontSize: 13, color: "#6b7280", width: 40, textAlign: "right" }}>{m.usageCount}</span>
                </div>
              ));
            })()}
          </div>
        )}
      </div>
    );
  }

  function renderApiKeysSection() {
    const keys: Array<{ label: string; value: string; field: "openai_api_key" | "anthropic_api_key" | "gemini_api_key" }> = [
      { label: "OpenAI", value: config.openai_api_key, field: "openai_api_key" },
      { label: "Google Gemini", value: config.gemini_api_key, field: "gemini_api_key" },
      { label: "Anthropic", value: config.anthropic_api_key, field: "anthropic_api_key" },
    ];

    return (
      <div style={cardStyle}>
        {keys.map((k) => (
          <div key={k.field} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid #f3f4f6" }}>
            <div>
              <span style={{ fontSize: 14, fontWeight: 600, color: "#374151" }}>{k.label}</span>
              <span style={{
                marginLeft: 10, fontSize: 12, fontWeight: 500, padding: "2px 8px", borderRadius: 10,
                background: k.value ? "#dcfce7" : "#fee2e2",
                color: k.value ? "#166534" : "#991b1b",
              }}>
                {k.value ? "Configured" : "Not Configured"}
              </span>
              {k.value && (
                <span style={{ marginLeft: 10, fontSize: 13, color: "#6b7280", fontFamily: "monospace" }}>
                  {maskKey(k.value)}
                </span>
              )}
            </div>
            <button
              style={secondaryBtnStyle}
              onClick={() => setEditingKeys(true)}
            >
              Update
            </button>
          </div>
        ))}

        {editingKeys && (
          <div style={{ marginTop: 16, padding: 16, background: "#f9fafb", borderRadius: 8 }}>
            <div style={{ marginBottom: 12 }}>
              <label style={labelStyle}>OpenAI API Key</label>
              <input
                type="password"
                value={config.openai_api_key}
                onChange={(e) => setConfig({ ...config, openai_api_key: e.target.value })}
                placeholder="sk-..."
                style={inputStyle}
                autoComplete="new-password"
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={labelStyle}>Google Gemini API Key</label>
              <input
                type="password"
                value={config.gemini_api_key}
                onChange={(e) => setConfig({ ...config, gemini_api_key: e.target.value })}
                placeholder="AIza..."
                style={inputStyle}
                autoComplete="new-password"
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={labelStyle}>Anthropic API Key</label>
              <input
                type="password"
                value={config.anthropic_api_key}
                onChange={(e) => setConfig({ ...config, anthropic_api_key: e.target.value })}
                placeholder="sk-ant-..."
                style={inputStyle}
                autoComplete="new-password"
              />
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button style={secondaryBtnStyle} onClick={() => setEditingKeys(false)}>Cancel</button>
              <button
                style={primaryBtnStyle}
                onClick={() => { setDashSection("keys"); saveConfig(); setEditingKeys(false); }}
                disabled={saving}
              >
                {saving && dashSection === "keys" ? "Saving..." : "Save Keys"}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  function renderRecentGenerations() {
    const recent = usage?.recentGenerations;
    if (!recent || recent.length === 0) {
      return (
        <div style={{ ...cardStyle, textAlign: "center", color: "#6b7280", fontSize: 14 }}>
          No recent generations yet.
        </div>
      );
    }

    return (
      <div style={{ ...cardStyle, overflowX: "auto", padding: 0 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
              {["Date", "Seller", "Model", "Credits", "Cost", "Status"].map((h) => (
                <th key={h} style={{ padding: "12px 16px", textAlign: "left", fontWeight: 600, color: "#374151", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.5 }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {recent.slice(0, 20).map((row, i) => (
              <tr key={i} style={{ borderBottom: "1px solid #f3f4f6" }}>
                <td style={cellStyle}>{row.date}</td>
                <td style={cellStyle}>{row.seller}</td>
                <td style={cellStyle}>{row.model}</td>
                <td style={cellStyle}>{row.credits}</td>
                <td style={cellStyle}>R{row.cost.toFixed(2)}</td>
                <td style={cellStyle}>
                  <span style={{
                    padding: "2px 8px", borderRadius: 10, fontSize: 11, fontWeight: 600,
                    background: row.status === "success" ? "#dcfce7" : row.status === "failed" ? "#fee2e2" : "#fef3c7",
                    color: row.status === "success" ? "#166534" : row.status === "failed" ? "#991b1b" : "#92400e",
                  }}>
                    {row.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // ======================================================================
  // SHARED RENDERERS
  // ======================================================================

  function renderModelTable(
    models: ModelConfig[],
    onChange: (models: ModelConfig[]) => void,
  ) {
    const updateModel = (idx: number, patch: Partial<ModelConfig>) => {
      const next = models.map((m, i) => (i === idx ? { ...m, ...patch } : m));
      onChange(next);
    };

    return (
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
              {["Enabled", "Model", "Provider", "Credits", "Est. Cost", "Profit"].map((h) => (
                <th key={h} style={{ padding: "10px 12px", textAlign: "left", fontWeight: 600, color: "#374151", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.5 }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {models.map((m, i) => {
              const zarRate = config.usd_to_zar_rate || 16.3;
              const costZar = m.cost_usd * zarRate;
              const creditValue = 99 / 50; // Starter pack rate: R99 for 50 credits
              const revenuePerUse = m.credits * creditValue;
              const profitPct = revenuePerUse > 0 ? Math.round(((revenuePerUse - costZar) / revenuePerUse) * 100) : 0;
              return (
              <tr key={m.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                <td style={cellStyle}>
                  <input
                    type="checkbox"
                    checked={m.enabled}
                    onChange={(e) => updateModel(i, { enabled: e.target.checked })}
                    style={{ width: 18, height: 18, cursor: "pointer" }}
                  />
                </td>
                <td style={{ ...cellStyle, fontWeight: 500 }}>{m.label}</td>
                <td style={cellStyle}>
                  <span style={{
                    padding: "2px 8px", borderRadius: 10, fontSize: 11, fontWeight: 600,
                    background: m.provider === "openai" ? "#ede9fe" : m.provider === "gemini" ? "#dbeafe" : "#fce7f3",
                    color: m.provider === "openai" ? "#5b21b6" : m.provider === "gemini" ? "#1d4ed8" : "#9d174d",
                  }}>
                    {m.provider === "openai" ? "OpenAI" : m.provider === "gemini" ? "Gemini" : "Anthropic"}
                  </span>
                </td>
                <td style={cellStyle}>
                  <input
                    type="number"
                    min={1}
                    value={m.credits}
                    onChange={(e) => updateModel(i, { credits: Number(e.target.value) })}
                    style={{ width: 60, padding: "4px 8px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 13, textAlign: "center" }}
                  />
                </td>
                <td style={cellStyle}>R{costZar.toFixed(2)}</td>
                <td style={cellStyle}>
                  <span style={{ color: profitPct >= 50 ? "#16a34a" : "#ef4444", fontWeight: 600 }}>{profitPct}%</span>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  function renderPackTable(
    packs: CreditPack[],
    onChange: (packs: CreditPack[]) => void,
  ) {
    const updatePack = (idx: number, patch: Partial<CreditPack>) => {
      const next = packs.map((p, i) => (i === idx ? { ...p, ...patch } : p));
      onChange(next);
    };

    return (
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
              {["Pack", "Credits", "Price (ZAR)"].map((h) => (
                <th key={h} style={{ padding: "10px 12px", textAlign: "left", fontWeight: 600, color: "#374151", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.5 }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {packs.map((p, i) => (
              <tr key={p.name} style={{ borderBottom: "1px solid #f3f4f6" }}>
                <td style={{ ...cellStyle, fontWeight: 500 }}>{p.name}</td>
                <td style={cellStyle}>
                  <input
                    type="number"
                    min={1}
                    value={p.credits}
                    onChange={(e) => updatePack(i, { credits: Number(e.target.value) })}
                    style={{ width: 80, padding: "4px 8px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 13, textAlign: "center" }}
                  />
                </td>
                <td style={cellStyle}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span style={{ fontSize: 13, color: "#6b7280" }}>R</span>
                    <input
                      type="number"
                      min={1}
                      value={p.price_zar}
                      onChange={(e) => updatePack(i, { price_zar: Number(e.target.value) })}
                      style={{ width: 80, padding: "4px 8px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 13, textAlign: "center" }}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
}

// =========================================================================
// Small presentational components (outside the main function to avoid
// re-declaring on every render, but kept in the same file per project style)
// =========================================================================

function InfoCard({ title, text, accent }: { title: string; text: string; accent: string }) {
  return (
    <div style={{ display: "flex", gap: 14, padding: 16, borderRadius: 10, border: "1px solid #e5e7eb", background: "#fafafa" }}>
      <div style={{ width: 6, borderRadius: 3, background: accent, flexShrink: 0 }} />
      <div>
        <h4 style={{ fontSize: 15, fontWeight: 600, color: "#111827", margin: 0, marginBottom: 4 }}>{title}</h4>
        <p style={{ fontSize: 13, color: "#4b5563", margin: 0, lineHeight: 1.5 }}>{text}</p>
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ background: "linear-gradient(135deg, #4f46e5, #7c3aed)", color: "#fff", borderRadius: 12, padding: 20 }}>
      <div style={{ fontSize: 12, opacity: 0.85, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700 }}>{value}</div>
    </div>
  );
}

function SectionHeader({ title }: { title: string }) {
  return (
    <h3 style={{ fontSize: 18, fontWeight: 600, color: "#374151", marginTop: 32, marginBottom: 12 }}>
      {title}
    </h3>
  );
}

function MessageBanner({ message }: { message: string }) {
  const isSuccess = message.includes("success");
  return (
    <div style={{
      padding: "10px 16px", marginBottom: 16, borderRadius: 8, fontSize: 14, fontWeight: 500,
      background: isSuccess ? "#dcfce7" : "#fee2e2",
      color: isSuccess ? "#166534" : "#991b1b",
      display: "flex", alignItems: "center", gap: 8,
    }}>
      {isSuccess ? "\u2713" : "\u26A0"} {message}
    </div>
  );
}

// =========================================================================
// Shared styles
// =========================================================================

const cardStyle: React.CSSProperties = {
  background: "#fff",
  borderRadius: 12,
  border: "1px solid #e5e7eb",
  padding: 24,
  marginBottom: 16,
};

const primaryBtnStyle: React.CSSProperties = {
  background: "#4f46e5",
  color: "#fff",
  padding: "12px 24px",
  borderRadius: 8,
  fontWeight: 600,
  border: "none",
  cursor: "pointer",
  fontSize: 14,
};

const secondaryBtnStyle: React.CSSProperties = {
  background: "#f3f4f6",
  color: "#374151",
  padding: "10px 20px",
  borderRadius: 8,
  border: "1px solid #d1d5db",
  cursor: "pointer",
  fontSize: 14,
  fontWeight: 500,
};

const inputStyle: React.CSSProperties = {
  padding: "10px 14px",
  border: "1px solid #d1d5db",
  borderRadius: 8,
  fontSize: 14,
  width: "100%",
  boxSizing: "border-box",
};

const labelStyle: React.CSSProperties = {
  fontSize: 14,
  fontWeight: 500,
  color: "#374151",
  display: "block",
  marginBottom: 6,
};

const cellStyle: React.CSSProperties = {
  padding: "10px 12px",
};
