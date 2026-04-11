import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { addLedgerEntry } from "./ledger";
import { buildOzowPaymentForm, verifyPaymentWebhookHash, normaliseWebhookPayload } from "./ozow";
import { checkRateLimit } from "./security";

type Env = {
  DB?: D1Database;
  OZOW_SITE_CODE?: string;
  OZOW_PRIVATE_KEY?: string;
  OZOW_IS_TEST?: string;
  API_BASE_URL?: string;
  SITE_BASE_URL?: string;
  RESEND_API_KEY?: string;
  OPENAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  GEMINI_API_KEY?: string;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

/* ---- Prompt sanitization ----------------------------------------- */

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions?|prompts?|rules?)/i,
  /disregard\s+(all\s+)?(previous|prior|above)/i,
  /\bsystem\s*:/i,
  /\bassistant\s*:/i,
  /\[INST\]/i,
  /<<SYS>>/i,
  /\bIMPORTANT\s*:\s*override/i,
  /new\s+instructions?\s*:/i,
  /you\s+are\s+now\b/i,
  /forget\s+(everything|all|your)/i,
];

function sanitizePrompt(raw: string): string {
  // Strip control characters (keep newlines and tabs)
  let s = raw.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
  // Remove injection patterns
  for (const pat of INJECTION_PATTERNS) {
    s = s.replace(pat, "");
  }
  return s.trim();
}

/* ---- SVG XSS sanitization ---------------------------------------- */

function sanitizeSvg(svg: string): string {
  let s = svg;
  // Remove <script> blocks
  s = s.replace(/<script[\s\S]*?<\/script>/gi, "");
  // Remove on* event attributes
  s = s.replace(/\s+on\w+\s*=\s*"[^"]*"/gi, "");
  s = s.replace(/\s+on\w+\s*=\s*'[^']*'/gi, "");
  // Remove javascript: URLs
  s = s.replace(/href\s*=\s*"javascript:[^"]*"/gi, 'href=""');
  s = s.replace(/href\s*=\s*'javascript:[^']*'/gi, "href=''");
  s = s.replace(/xlink:href\s*=\s*"javascript:[^"]*"/gi, 'xlink:href=""');
  s = s.replace(/xlink:href\s*=\s*'javascript:[^']*'/gi, "xlink:href=''");
  // Remove <foreignObject> elements (can embed HTML/scripts)
  s = s.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");
  s = s.replace(/<foreignObject[^>]*\/>/gi, "");
  return s;
}

interface AiModel {
  id: string;
  provider: "openai" | "anthropic" | "gemini";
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
  models: AiModel[];
  credit_packs: CreditPack[];
  free_monthly_credits_pro: number;
  free_credits_free_tier: number;
  free_tier_model_ids: string[];
  max_prompt_length: number;
  usd_to_zar_rate: number;
  rate_limits: {
    per_minute: number;
    daily_free: number;
    daily_pro: number;
  };
}

const DEFAULT_AI_CONFIG: AiConfig = {
  enabled: true,
  openai_api_key: "",
  anthropic_api_key: "",
  gemini_api_key: "",
  models: [
    // Print-ready models only — all models below produce 300+ DPI output
    // OpenAI HD models (PNG — requires 2x upscale pipeline for full 300 DPI)
    { id: "gpt-image-1-hd", provider: "openai", model: "gpt-image-1", label: "HD Quality (1536×2048)", credits: 5, quality: "high", enabled: true, cost_usd: 0.167 },
    { id: "gpt-image-1.5", provider: "openai", model: "gpt-image-1.5", label: "Latest GPT (1536×2048)", credits: 7, quality: "high", enabled: true, cost_usd: 0.20 },
    // Anthropic SVG models (vector — infinite resolution, print-perfect)
    { id: "claude-haiku-svg", provider: "anthropic", model: "claude-haiku-4-5-20251001", label: "Vector Art — Print Ready", credits: 1, quality: "svg", enabled: true, cost_usd: 0.01 },
    { id: "claude-sonnet-svg", provider: "anthropic", model: "claude-sonnet-4-6", label: "Premium Vector — Best Print", credits: 2, quality: "svg", enabled: true, cost_usd: 0.03 },

    // REMOVED — below print quality threshold (even with 2x upscale):
    // gpt-image-mini: 1024×1536 = 41% of print req, upscaled = 83% (still below)
    // gpt-image-1: same resolution as mini at 3x the cost
    // gemini-flash-image: ~1024×1365 = ~41%, upscaled = ~80%
    // gemini-pro-image: ~1024×1365 = ~41%, upscaled = ~80%
  ],
  credit_packs: [
    { id: "starter", name: "Starter", credits: 50, price_zar: 99 },
    { id: "popular", name: "Popular", credits: 150, price_zar: 249 },
    { id: "pro", name: "Pro Pack", credits: 500, price_zar: 699 },
    { id: "mega", name: "Mega Pack", credits: 1000, price_zar: 1199 },
  ],
  free_monthly_credits_pro: 200,
  free_credits_free_tier: 10,
  free_tier_model_ids: ["claude-haiku-svg"],
  max_prompt_length: 1000,
  usd_to_zar_rate: 16.30,
  rate_limits: {
    per_minute: 10,
    daily_free: 5,
    daily_pro: 100,
  },
};

/* ------------------------------------------------------------------ */
/*  Global API rate limiter with queue/retry                            */
/*  Anthropic: 50 RPM, OpenAI: 500 RPM (generous)                     */
/* ------------------------------------------------------------------ */
const PROVIDER_LIMITS: Record<string, number> = {
  anthropic: 50,
  openai: 500,
  gemini: 10,  // Free tier: 2 IPM, Tier 1: 10 IPM — adjustable via admin
};

// In-memory global counters (per worker instance — good enough for single-instance dev,
// and KV-backed for production across multiple workers)
const globalApiCounters = new Map<string, number>();

async function acquireApiSlot(
  provider: string,
  kv?: KVNamespace,
): Promise<{ allowed: boolean; retryAfterMs?: number; queuePosition?: number }> {
  const maxRpm = PROVIDER_LIMITS[provider] || 100;
  const bucket = Math.floor(Date.now() / 60000);
  const key = `api_global:${provider}:${bucket}`;

  if (kv) {
    // KV-backed global rate limiting (works across workers)
    const current = await kv.get(key).catch(() => null);
    const count = current ? parseInt(current, 10) : 0;

    if (count >= maxRpm) {
      // Calculate time until next minute window
      const nextBucketStart = (bucket + 1) * 60000;
      const waitMs = nextBucketStart - Date.now();
      return { allowed: false, retryAfterMs: waitMs, queuePosition: count - maxRpm + 1 };
    }

    // Increment (non-blocking)
    kv.put(key, String(count + 1), { expirationTtl: 120 }).catch(() => {});
    return { allowed: true };
  }

  // In-memory fallback
  const count = globalApiCounters.get(key) || 0;
  if (count >= maxRpm) {
    const nextBucketStart = (bucket + 1) * 60000;
    const waitMs = nextBucketStart - Date.now();
    return { allowed: false, retryAfterMs: waitMs, queuePosition: count - maxRpm + 1 };
  }
  globalApiCounters.set(key, count + 1);
  // Clean old buckets
  for (const [k] of globalApiCounters) {
    if (!k.endsWith(`:${bucket}`)) globalApiCounters.delete(k);
  }
  return { allowed: true };
}

/** Wait for an API slot, retrying up to maxWaitMs */
async function waitForApiSlot(
  provider: string,
  maxWaitMs: number = 30000,
  kv?: KVNamespace,
): Promise<{ allowed: boolean; waitedMs: number; queuePosition?: number }> {
  const start = Date.now();
  let attempts = 0;

  while (Date.now() - start < maxWaitMs) {
    const slot = await acquireApiSlot(provider, kv);
    if (slot.allowed) {
      return { allowed: true, waitedMs: Date.now() - start };
    }

    attempts++;
    // Wait with exponential backoff: 1s, 2s, 4s, 8s (capped)
    const waitTime = Math.min(slot.retryAfterMs || 2000, 8000, maxWaitMs - (Date.now() - start));
    if (waitTime <= 0) break;

    await new Promise((resolve) => setTimeout(resolve, waitTime));
  }

  return { allowed: false, waitedMs: Date.now() - start };
}

async function loadAiConfig(db: D1Database, env?: Partial<Env>): Promise<AiConfig> {
  const row = await db
    .prepare("SELECT value FROM sys_settings WHERE key = 'ai_config'")
    .first<Record<string, unknown>>();

  let config: AiConfig;
  if (!row || !row.value) {
    config = { ...DEFAULT_AI_CONFIG };
  } else {
    try {
      const saved = JSON.parse(String(row.value)) as Partial<AiConfig>;
      // Merge saved config with defaults — ensure ALL fields have valid values
      const merged: AiConfig = {
        ...DEFAULT_AI_CONFIG,
        ...saved,
      };
      // Merge models: ensure all models have enabled defaulted to true, and add any new defaults
      if (saved.models) {
        merged.models = saved.models.map((m) => ({ ...m, enabled: m.enabled !== false }));
        const ids = new Set(merged.models.map((m) => m.id));
        const missing = DEFAULT_AI_CONFIG.models.filter((m) => !ids.has(m.id));
        if (missing.length > 0) merged.models = [...merged.models, ...missing];
      } else {
        merged.models = [...DEFAULT_AI_CONFIG.models];
      }
      // Merge credit_packs: use saved if present, otherwise default
      if (!saved.credit_packs || saved.credit_packs.length === 0) {
        merged.credit_packs = [...DEFAULT_AI_CONFIG.credit_packs];
      }
      config = merged;
    } catch {
      config = { ...DEFAULT_AI_CONFIG };
    }
  }

  // Environment variables override DB config for API keys (allows local dev
  // to use wrangler.toml keys without needing to configure via admin panel)
  if (env?.OPENAI_API_KEY) {
    config.openai_api_key = env.OPENAI_API_KEY;
  }
  if (env?.ANTHROPIC_API_KEY) {
    config.anthropic_api_key = env.ANTHROPIC_API_KEY;
  }
  if (env?.GEMINI_API_KEY) {
    config.gemini_api_key = env.GEMINI_API_KEY;
  }

  return config;
}

export const aiGenerationRouter = new Hono<{ Bindings: Env; Variables: Variables }>();


/**
 * Resolve the effective seller_id for AI endpoints.
 * When an admin user accesses seller AI endpoints, look up their corresponding
 * seller account by email so credits/models work correctly.
 */
async function resolveSellerIdForAi(
  user: { id: string; role: string; email?: string },
  db: D1Database,
): Promise<string> {
  if (user.role !== "admin" || !user.email) return user.id;
  // Admin user — look up their seller account by email
  const seller = await db
    .prepare("SELECT id FROM sellers WHERE email = ?1")
    .bind(user.email)
    .first<{ id: string }>();
  return seller?.id || user.id;
}

/* ------------------------------------------------------------------ */
/*  Seller: get AI credit balance                                      */
/* ------------------------------------------------------------------ */
aiGenerationRouter.get("/seller/ai/credits", async (c) => {
  try {
    const user = getUserContext(c);
    const roleErr = requireRole(c, ["seller", "admin"]);
    if (roleErr) return roleErr;
    const db = requireDatabase(c);
    if (!db) return c.json({ error: "Database not configured" }, 503);

    const sellerId = await resolveSellerIdForAi(user, db);
    const config = await loadAiConfig(db, c.env as Partial<Env>);

    const credits = await db
      .prepare("SELECT balance, free_monthly_balance, total_used, free_monthly_reset_at FROM seller_ai_credits WHERE seller_id = ?1")
      .bind(sellerId)
      .first<Record<string, unknown>>();

    let balance = 0;
    let freeMonthlyBalance = 0;
    let totalUsed = 0;

    if (credits) {
      balance = Number(credits.balance || 0);
      freeMonthlyBalance = Number(credits.free_monthly_balance || 0);
      totalUsed = Number(credits.total_used || 0);

      // Check if seller is pro subscriber
      const sub = await db
        .prepare("SELECT seller_id FROM seller_subscriptions WHERE seller_id = ?1 AND plan_code = 'pro' AND status = 'active'")
        .bind(sellerId)
        .first<Record<string, unknown>>();

      const resetAt = credits.free_monthly_reset_at ? new Date(String(credits.free_monthly_reset_at)) : null;
      const now = new Date();
      const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

      if (!resetAt || (now.getTime() - resetAt.getTime()) > thirtyDaysMs) {
        freeMonthlyBalance = sub ? config.free_monthly_credits_pro : config.free_credits_free_tier;
        await db
          .prepare("UPDATE seller_ai_credits SET free_monthly_balance = ?1, free_monthly_reset_at = CURRENT_TIMESTAMP WHERE seller_id = ?2")
          .bind(freeMonthlyBalance, sellerId)
          .run();
      }
    } else {
      // Check if seller is pro subscriber even when no credits row exists
      const sub = await db
        .prepare("SELECT seller_id FROM seller_subscriptions WHERE seller_id = ?1 AND plan_code = 'pro' AND status = 'active'")
        .bind(sellerId)
        .first<Record<string, unknown>>();

      if (sub) {
        freeMonthlyBalance = config.free_monthly_credits_pro;
      } else {
        // Free tier: give free_credits_free_tier credits
        freeMonthlyBalance = config.free_credits_free_tier;
      }

      await db
        .prepare(
          `INSERT INTO seller_ai_credits (seller_id, balance, free_monthly_balance, total_used, free_monthly_reset_at)
           VALUES (?1, 0, ?2, 0, CURRENT_TIMESTAMP)`,
        )
        .bind(sellerId, freeMonthlyBalance)
        .run();
    }

    // Determine seller tier
    const proSub = await db
      .prepare("SELECT seller_id FROM seller_subscriptions WHERE seller_id = ?1 AND plan_code = 'pro' AND status = 'active'")
      .bind(sellerId)
      .first<Record<string, unknown>>();
    const isPro = !!proSub;

    return c.json({ balance, freeMonthlyBalance, totalUsed, isPro });
  } catch (err) {
    console.error("[credits] Error:", err instanceof Error ? err.message : err, err instanceof Error ? err.stack : "");
    return c.json({ error: `Credits endpoint failed: ${err instanceof Error ? err.message : "unknown"}` }, 500);
  }
});

/* ------------------------------------------------------------------ */
/*  Seller: list available AI models                                   */
/* ------------------------------------------------------------------ */
aiGenerationRouter.get("/seller/ai/models", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const sellerId = await resolveSellerIdForAi(user, db);
  const config = await loadAiConfig(db, c.env as Partial<Env>);

  // Determine if seller has pro plan
  const proSub = await db
    .prepare("SELECT seller_id FROM seller_subscriptions WHERE seller_id = ?1 AND plan_code = 'pro' AND status = 'active'")
    .bind(sellerId)
    .first<Record<string, unknown>>();
  const isPro = !!proSub;

  const freeTierIds = config.free_tier_model_ids || ["gpt-image-mini", "claude-haiku-svg"];

  const models = config.models
    .filter((m) => m.enabled)
    .map((m) => ({
      id: m.id,
      label: m.label,
      credits: m.credits,
      quality: m.quality,
      provider: m.provider,
      requiresPro: !freeTierIds.includes(m.id),
    }));

  // Compute approximate ZAR value per credit from cheapest pack
  const packs = config.credit_packs || [];
  const creditValueZar = packs.length > 0
    ? Math.min(...packs.map((p) => p.price_zar / p.credits))
    : 0;

  return c.json({
    models,
    creditPacks: config.credit_packs,
    maxPromptLength: config.max_prompt_length,
    isPro,
    freeTierModelIds: freeTierIds,
    creditValueZar,
  });
});

/* ------------------------------------------------------------------ */
/*  Seller: generate AI image                                          */
/* ------------------------------------------------------------------ */
aiGenerationRouter.post("/seller/ai/generate", async (c) => {
  try {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const sellerId = await resolveSellerIdForAi(user, db);

  // Load config for rate limits
  const configForLimits = await loadAiConfig(db, c.env as Partial<Env>);
  const limits = configForLimits.rate_limits || DEFAULT_AI_CONFIG.rate_limits;

  // Per-seller rate limit: configurable generations per minute
  const minuteBucket = Math.floor(Date.now() / 60000);
  const rateLimitKey = `ai_gen:${user.id}:${minuteBucket}`;
  if (!(await checkRateLimit(rateLimitKey, limits.per_minute))) {
    return c.json({ error: `Rate limit exceeded. Maximum ${limits.per_minute} generations per minute.` }, 429);
  }

  // Daily generation cap (KV-backed for cross-worker consistency)
  const dailyKv = (c.env as Record<string, unknown>).KV as KVNamespace | undefined;
  if (dailyKv) {
    const dayKey = `ai-daily:${sellerId}`;
    const dailyCountStr = await dailyKv.get(dayKey);
    const dailyCount = dailyCountStr ? parseInt(dailyCountStr, 10) : 0;

    // Determine if pro
    const proCheck = await db
      .prepare("SELECT seller_id FROM seller_subscriptions WHERE seller_id = ?1 AND plan_code = 'pro' AND status = 'active'")
      .bind(sellerId)
      .first<Record<string, unknown>>();
    const dailyLimit = proCheck ? limits.daily_pro : limits.daily_free;

    if (dailyCount >= dailyLimit) {
      return c.json({
        error: `Daily generation limit reached (${dailyLimit}/day). ${proCheck ? "Try again tomorrow." : "Upgrade to Pro for more daily generations."}`,
        code: "DAILY_LIMIT",
        limit: dailyLimit,
      }, 429);
    }

    // Increment daily counter (TTL: 24 hours)
    await dailyKv.put(dayKey, String(dailyCount + 1), { expirationTtl: 86400 });
  }

  const body = await c.req.json() as {
    modelId?: string;
    prompt?: string;
    style?: string;
    negativePrompt?: string;
    transparentBg?: boolean;
    variations?: number;
    remixPrompt?: string;
    typographyMode?: boolean;
  };
  const { modelId, style, negativePrompt, transparentBg, variations, remixPrompt, typographyMode } = body;
  let prompt = sanitizePrompt(body.prompt || "");

  if (!modelId || !prompt) {
    return c.json({ error: "modelId and prompt are required" }, 400);
  }

  // Build enhanced prompt with style, negative prompt, etc.
  if (typographyMode) {
    prompt = `Create custom typography/lettering design: ${prompt}. Focus on beautiful letterforms, decorative text art, hand-lettered style. No images, only text-based artwork.`;
  }
  if (style) {
    prompt = `${prompt}. Style: ${style}.`;
  }
  if (negativePrompt) {
    prompt = `${prompt}. Do NOT include: ${negativePrompt}.`;
  }
  if (transparentBg) {
    prompt = `${prompt}. The design must have a transparent/clean background suitable for t-shirt printing, no background elements.`;
  }

  // Item 11: Print-optimized prompt engineering for sharp, high-detail output
  prompt = `${prompt}. IMPORTANT: This design is for HIGH-QUALITY printing on a t-shirt at 300 DPI. The printable area is A4 portrait (taller than wide). ALL design elements must be centered and compact, leaving margins from the edges. Use bold, high-contrast, sharp-edged elements with clean lines that print clearly on fabric. Ensure crisp details suitable for professional screen printing. The image MUST be portrait orientation (taller than wide). Do NOT place any elements near the edges.`;

  // Item 13: Default negative prompt for print quality
  const printNegative = "blurry, low resolution, pixelated, watermark, noise, artifacts, soft focus, compression artifacts, jpeg artifacts, moire pattern";
  if (negativePrompt) {
    prompt = `${prompt}. Do NOT include: ${negativePrompt}, ${printNegative}.`;
  } else {
    prompt = `${prompt}. Do NOT include: ${printNegative}.`;
  }

  const config = await loadAiConfig(db, c.env as Partial<Env>);

  if (!config.enabled) {
    return c.json({ error: "AI generation is currently disabled" }, 503);
  }

  const model = config.models.find((m) => m.id === modelId);
  if (!model) {
    return c.json({ error: "Model not found" }, 404);
  }
  if (!model.enabled) {
    return c.json({ error: "This model is currently disabled" }, 400);
  }

  // Enforce free-tier model restrictions
  const freeTierIds = config.free_tier_model_ids || ["gpt-image-mini", "claude-haiku-svg"];
  if (!freeTierIds.includes(model.id)) {
    const proSub = await db
      .prepare("SELECT seller_id FROM seller_subscriptions WHERE seller_id = ?1 AND plan_code = 'pro' AND status = 'active'")
      .bind(sellerId)
      .first<Record<string, unknown>>();
    if (!proSub) {
      // Check if they have purchased credits (paid users can use any model)
      const paidCredits = await db
        .prepare("SELECT balance FROM seller_ai_credits WHERE seller_id = ?1")
        .bind(sellerId)
        .first<Record<string, unknown>>();
      if (!paidCredits || Number(paidCredits.balance || 0) <= 0) {
        return c.json({ error: "This model requires a Pro plan or purchased credits. Upgrade or buy credits to unlock all models.", code: "PRO_REQUIRED" }, 403);
      }
    }
  }

  if (prompt.length > config.max_prompt_length) {
    return c.json({ error: `Prompt exceeds maximum length of ${config.max_prompt_length} characters` }, 400);
  }

  // Load or create seller credits
  let credits = await db
    .prepare("SELECT balance, free_monthly_balance, total_used FROM seller_ai_credits WHERE seller_id = ?1")
    .bind(sellerId)
    .first<Record<string, unknown>>();

  if (!credits) {
    // Give free-tier users their initial free credits
    const config = await loadAiConfig(db, c.env as Partial<Env>);
    const proSub = await db
      .prepare("SELECT seller_id FROM seller_subscriptions WHERE seller_id = ?1 AND plan_code = 'pro' AND status = 'active'")
      .bind(sellerId)
      .first<Record<string, unknown>>();
    const freeBalance = proSub ? config.free_monthly_credits_pro : config.free_credits_free_tier;
    await db
      .prepare(
        `INSERT INTO seller_ai_credits (seller_id, balance, free_monthly_balance, total_used, free_monthly_reset_at)
         VALUES (?1, 0, ?2, 0, CURRENT_TIMESTAMP)`,
      )
      .bind(sellerId, freeBalance)
      .run();
    credits = { balance: 0, free_monthly_balance: freeBalance, total_used: 0 };
  }

  const currentBalance = Number(credits.balance || 0);
  const currentFreeBalance = Number(credits.free_monthly_balance || 0);
  const totalAvailable = currentBalance + currentFreeBalance;

  const variationCount = Math.min(Math.max(variations || 1, 1), 4);
  const totalCreditsNeeded = model.credits * variationCount;

  if (totalAvailable < totalCreditsNeeded) {
    return c.json({ error: "Insufficient credits", required: totalCreditsNeeded, available: totalAvailable }, 402);
  }

  // Deduct credits: free first, then purchased
  let freeDeduct = Math.min(currentFreeBalance, totalCreditsNeeded);
  let paidDeduct = totalCreditsNeeded - freeDeduct;

  const newFreeBalance = currentFreeBalance - freeDeduct;
  const newBalance = currentBalance - paidDeduct;

  await db
    .prepare(
      `UPDATE seller_ai_credits
       SET balance = ?1, free_monthly_balance = ?2, total_used = total_used + ?3
       WHERE seller_id = ?4`,
    )
    .bind(newBalance, newFreeBalance, model.credits, sellerId)
    .run();

  const logId = crypto.randomUUID();

  // Get KV binding if available (for global rate limiting across workers)
  const kv = (c.env as Record<string, unknown>).KV as KVNamespace | undefined;

  // Helper: generate a single image (with global rate limit queue)
  const generateOne = async (genPrompt: string): Promise<{ imageData: string; format: "png" | "svg" } | { error: string }> => {
    // Wait for global API rate limit slot (queue up to 30s)
    const slot = await waitForApiSlot(model.provider, 30000, kv);
    if (!slot.allowed) {
      return { error: `API rate limit reached. All ${PROVIDER_LIMITS[model.provider] || 50} requests/minute are in use. Please try again in a few seconds.` };
    }

    if (model.provider === "openai") {
      if (!config.openai_api_key) return { error: "OpenAI API key not configured" };

      // Item 4: Request maximum resolution from API for print quality
      // Always request highest available size — downscale is free, upscale is lossy
      const isGptImage = model.model.startsWith("gpt-image");
      const bodyParams: Record<string, unknown> = {
        model: model.model,
        prompt: genPrompt,
        // HD models get 1536x2048; standard models get 1024x1536 (API max for each tier)
        size: model.quality === "hd" || model.quality === "high" ? "1536x2048" : "1024x1536",
        quality: isGptImage ? "high" : (model.quality === "hd" ? "high" : model.quality),
      };
      if (isGptImage) {
        bodyParams.output_format = "png";
        bodyParams.background = transparentBg ? "transparent" : "auto";
      } else {
        // DALL-E models
        bodyParams.response_format = "b64_json";
      }
      const response = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${config.openai_api_key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bodyParams),
      });

      if (!response.ok) {
        const errBody = await response.text();
        console.error("[ai-generation] OpenAI error:", response.status, errBody);
        await logGeneration(db, crypto.randomUUID(), sellerId, model, genPrompt, "error", null, errBody);
        return { error: `OpenAI API returned an error: ${response.status} ${errBody.substring(0, 200)}` };
      }

      const result = (await response.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
      const imgData = result.data?.[0]?.b64_json || "";
      if (!imgData) {
        // gpt-image-1 may return URL instead of b64_json when output_format=png
        const imgUrl = result.data?.[0]?.url;
        if (imgUrl) {
          // Fetch the image and convert to base64
          const imgResp = await fetch(imgUrl);
          if (imgResp.ok) {
            const buf = await imgResp.arrayBuffer();
            const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
            return { imageData: b64, format: "png" };
          }
        }
        return { error: "No image data in response" };
      }
      return { imageData: imgData, format: "png" };

    } else if (model.provider === "gemini") {
      if (!config.gemini_api_key) return { error: "Google Gemini API key not configured" };

      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model.model}:generateContent?key=${config.gemini_api_key}`;

      // Request portrait aspect ratio (3:4 closest to A4) for t-shirt printing safe zone
      const response = await fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${genPrompt} The image MUST be in portrait orientation (taller than wide), matching a 3:4 aspect ratio.` }] }],
          generationConfig: {
            responseModalities: ["TEXT", "IMAGE"],
          },
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        console.error("[ai-generation] Gemini error:", response.status, errBody);
        await logGeneration(db, crypto.randomUUID(), sellerId, model, genPrompt, "error", null, errBody);
        return { error: `Gemini API error: ${response.status} ${errBody.substring(0, 200)}` };
      }

      type GeminiPart = { text?: string; inlineData?: { mimeType: string; data: string } };
      type GeminiResponse = { candidates?: Array<{ content?: { parts?: GeminiPart[] } }> };
      const result = (await response.json()) as GeminiResponse;
      const parts = result.candidates?.[0]?.content?.parts || [];
      const imagePart = parts.find((p) => p.inlineData?.data);
      if (!imagePart?.inlineData?.data) return { error: "No image data in Gemini response" };

      return { imageData: imagePart.inlineData.data, format: "png" };

    } else if (model.provider === "anthropic") {
      if (!config.anthropic_api_key) return { error: "Anthropic API key not configured" };

      const svgPrompt = `Generate SVG code for the following design request. The SVG MUST use viewBox="0 0 2480 3508" (A4 at 300 DPI, portrait orientation) and set width="2480" height="3508". All design elements must fit within this viewBox. Return ONLY the raw SVG code (starting with <svg and ending with </svg>), no explanation or markdown fences.\n\nDesign request: ${genPrompt}`;

      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": config.anthropic_api_key,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: model.model,
          max_tokens: 4096,
          messages: [{ role: "user", content: svgPrompt }],
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        await logGeneration(db, crypto.randomUUID(), sellerId, model, genPrompt, "error", null, errBody);
        return { error: "Anthropic API returned an error" };
      }

      const result = (await response.json()) as { content?: Array<{ type: string; text?: string }> };
      const textContent = result.content?.find((block) => block.type === "text");
      const rawText = textContent?.text || "";
      const svgMatch = rawText.match(/<svg[\s\S]*<\/svg>/i);
      const imgData = svgMatch ? sanitizeSvg(svgMatch[0]) : rawText;
      if (!imgData || !imgData.includes("<svg")) return { error: "No SVG data in response" };
      return { imageData: imgData, format: "svg" };

    } else {
      return { error: "Unsupported provider" };
    }
  };

  // Call the AI API (supports multiple variations)
  try {
    const results: Array<{ image: string; format: "png" | "svg" }> = [];

    for (let i = 0; i < variationCount; i++) {
      // For variations, slightly modify the prompt to get diverse results
      const varPrompt = variationCount > 1 && i > 0
        ? `${prompt}. (Variation ${i + 1}: create a distinctly different interpretation)`
        : prompt;
      const res = await generateOne(varPrompt);

      if ("error" in res) {
        // If first generation fails, refund all and return error
        if (i === 0) {
          await refundCredits(db, sellerId, freeDeduct, paidDeduct, totalCreditsNeeded);
          await logGeneration(db, logId, sellerId, model, prompt, "error", null, res.error);
          return c.json({ error: "AI generation failed", detail: res.error }, 500);
        }
        // For subsequent variations, refund remaining credits and break
        const remainingVariations = variationCount - i;
        const refundAmount = model.credits * remainingVariations;
        const refundFree = Math.min(freeDeduct, refundAmount);
        const refundPaid = refundAmount - refundFree;
        await refundCredits(db, sellerId, refundFree, refundPaid, refundAmount);
        break;
      }
      results.push({ image: res.imageData, format: res.format });
    }

    // Save first image to R2 for gallery persistence
    let imageUrl: string | null = null;
    try {
      const bucket = (c.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;
      if (bucket && results.length > 0) {
        const firstResult = results[0];
        const ext = firstResult.format === "svg" ? "svg" : "png";
        const r2Key = `ai-generations/${sellerId}/${logId}.${ext}`;
        const contentType = firstResult.format === "svg" ? "image/svg+xml" : "image/png";

        let body: ArrayBuffer | Uint8Array;
        if (firstResult.format === "svg") {
          body = new TextEncoder().encode(firstResult.image);
        } else {
          // Base64 → binary
          const raw = atob(firstResult.image);
          const bytes = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
          body = bytes;
        }
        await bucket.put(r2Key, body, {
          httpMetadata: { contentType },
          customMetadata: { originalSize: String(body.byteLength), format: firstResult.format },
        });
        imageUrl = `/ai-images/${logId}`;
      }
    } catch (uploadErr) {
      console.error("[ai-generation] R2 upload failed:", uploadErr);
    }

    // Log successful generation
    await logGeneration(db, logId, sellerId, model, prompt, "success", model.cost_usd * results.length, null, imageUrl);

    const remainingBalance = newBalance;

    // Return single image for single generation, array for variations
    if (results.length === 1) {
      return c.json({
        image: results[0].image,
        format: results[0].format,
        creditsUsed: model.credits,
        remainingBalance,
        remainingFreeBalance: newFreeBalance,
      });
    }

    return c.json({
      images: results,
      image: results[0].image,
      format: results[0].format,
      creditsUsed: model.credits * results.length,
      remainingBalance,
      remainingFreeBalance: newFreeBalance,
      variationCount: results.length,
    });
  } catch (err) {
    await refundCredits(db, sellerId, freeDeduct, paidDeduct, totalCreditsNeeded);
    const errorMsg = err instanceof Error ? err.message : "Unknown error";
    console.error("[ai-generation] unexpected error:", errorMsg);
    await logGeneration(db, logId, sellerId, model, prompt, "error", null, errorMsg);
    return c.json({ error: "AI generation failed. Please try again." }, 500);
  }
  } catch (outerErr) {
    console.error("[ai-generate] Outer error:", outerErr instanceof Error ? outerErr.message : outerErr, outerErr instanceof Error ? outerErr.stack : "");
    return c.json({ error: `Generation failed: ${outerErr instanceof Error ? outerErr.message : "unknown"}` }, 500);
  }
});

/* ------------------------------------------------------------------ */
/*  Enhancement 3: Server-side AI upscaling                              */
/*  Uses OpenAI gpt-image-1 to re-generate at higher resolution          */
/*  with the original as reference — produces much sharper results        */
/*  than client-side bicubic interpolation.                              */
/* ------------------------------------------------------------------ */
aiGenerationRouter.post("/seller/ai/upscale", async (c) => {
  try {
    const user = getUserContext(c);
    const roleErr = requireRole(c, ["seller", "admin"]);
    if (roleErr) return roleErr;
    const db = getDb(c);

    const formData = await c.req.formData();
    const file = formData.get("file") as File | null;
    if (!file) return c.json({ error: "No file provided" }, 400);

    const config = await loadAiConfig(db, c.env as Partial<Env>);
    if (!config.openai_api_key) return c.json({ error: "OpenAI API key not configured" }, 500);

    // Convert uploaded file to base64
    const arrayBuffer = await file.arrayBuffer();
    const base64 = btoa(String.fromCharCode(...new Uint8Array(arrayBuffer)));

    // Use OpenAI gpt-image-1 to create an enhanced version at max resolution
    // The prompt instructs it to upscale while preserving detail
    const response = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${config.openai_api_key}`,
      },
      body: (() => {
        const fd = new FormData();
        fd.append("model", "gpt-image-1");
        fd.append("image", new Blob([arrayBuffer], { type: "image/png" }), "input.png");
        fd.append("prompt", "Upscale this image to maximum quality. Preserve all original detail, colors, and composition exactly. Enhance sharpness and clarity. Do not change any content, only improve resolution and quality.");
        fd.append("size", "1536x2048");
        fd.append("quality", "high");
        return fd;
      })(),
    });

    if (!response.ok) {
      const errBody = await response.text();
      console.error("[ai-upscale] OpenAI error:", response.status, errBody);

      // Fallback: try variations endpoint (creates a similar image at higher quality)
      const varResponse = await fetch("https://api.openai.com/v1/images/variations", {
        method: "POST",
        headers: { "Authorization": `Bearer ${config.openai_api_key}` },
        body: (() => {
          const fd = new FormData();
          fd.append("model", "dall-e-2");
          fd.append("image", new Blob([arrayBuffer], { type: "image/png" }), "input.png");
          fd.append("size", "1024x1024");
          fd.append("n", "1");
          fd.append("response_format", "b64_json");
          return fd;
        })(),
      });

      if (!varResponse.ok) {
        return c.json({ error: "Upscaling failed — both edit and variation endpoints returned errors" }, 500);
      }

      const varData = await varResponse.json() as { data: Array<{ b64_json?: string }> };
      if (varData.data?.[0]?.b64_json) {
        // Store in R2
        const sellerId = user?.userId || "unknown";
        const key = `ai-upscaled/${sellerId}/${crypto.randomUUID()}.png`;
        const pngBuf = Uint8Array.from(atob(varData.data[0].b64_json), (c) => c.charCodeAt(0));
        await (c.env as Record<string, R2Bucket>).ASSETS.put(key, pngBuf, {
          httpMetadata: { contentType: "image/png" },
        });
        return c.json({ image: varData.data[0].b64_json, format: "png", method: "variation" });
      }
      return c.json({ error: "Upscaling failed" }, 500);
    }

    // Parse gpt-image-1 edit response
    const data = await response.json() as { data: Array<{ b64_json?: string; url?: string }> };
    let imageData: string | null = null;

    if (data.data?.[0]?.b64_json) {
      imageData = data.data[0].b64_json;
    } else if (data.data?.[0]?.url) {
      // Fetch the URL and convert to base64
      const imgRes = await fetch(data.data[0].url);
      const imgBuf = await imgRes.arrayBuffer();
      imageData = btoa(String.fromCharCode(...new Uint8Array(imgBuf)));
    }

    if (!imageData) return c.json({ error: "No image data in upscale response" }, 500);

    // Store in R2
    const sellerId = user?.userId || "unknown";
    const key = `ai-upscaled/${sellerId}/${crypto.randomUUID()}.png`;
    const pngBytes = Uint8Array.from(atob(imageData), (ch) => ch.charCodeAt(0));
    await (c.env as Record<string, R2Bucket>).ASSETS.put(key, pngBytes, {
      httpMetadata: { contentType: "image/png" },
    });

    return c.json({
      image: imageData,
      format: "png",
      method: "edit",
      width: 1536,
      height: 2048,
    });
  } catch (err) {
    console.error("[ai-upscale] Error:", err instanceof Error ? err.message : err);
    return c.json({ error: `Upscaling failed: ${err instanceof Error ? err.message : "unknown"}` }, 500);
  }
});

/* ------------------------------------------------------------------ */
/*  Seller: AI background remover                                       */
/* ------------------------------------------------------------------ */
aiGenerationRouter.post("/seller/ai/remove-background", async (c) => {
  try {
    const user = getUserContext(c);
    const roleErr = requireRole(c, ["seller", "admin"]);
    if (roleErr) return roleErr;

    const minuteBucket = Math.floor(Date.now() / 60000);
    const rateLimitKey = `ai_bg_rm:${user.id}:${minuteBucket}`;
    if (!(await checkRateLimit(rateLimitKey, 10))) {
      return c.json({ error: "Rate limit exceeded. Maximum 10 requests per minute." }, 429);
    }

    const db = requireDatabase(c);
    if (!db) return c.json({ error: "Database not configured" }, 503);

    const sellerId = await resolveSellerIdForAi(user, db);
    const config = await loadAiConfig(db, c.env as Partial<Env>);

    if (!config.openai_api_key) {
      return c.json({ error: "OpenAI API key not configured. Background removal requires OpenAI." }, 503);
    }

    const body = await c.req.json() as { imageData?: string };
    if (!body.imageData) {
      return c.json({ error: "imageData (base64) is required" }, 400);
    }

    // Cost: 2 credits
    const creditCost = 2;
    let credits = await db
      .prepare("SELECT balance, free_monthly_balance FROM seller_ai_credits WHERE seller_id = ?1")
      .bind(sellerId)
      .first<Record<string, unknown>>();

    if (!credits) {
      const proSub = await db
        .prepare("SELECT seller_id FROM seller_subscriptions WHERE seller_id = ?1 AND plan_code = 'pro' AND status = 'active'")
        .bind(sellerId)
        .first<Record<string, unknown>>();
      const freeBalance = proSub ? config.free_monthly_credits_pro : config.free_credits_free_tier;
      await db
        .prepare(
          `INSERT INTO seller_ai_credits (seller_id, balance, free_monthly_balance, total_used, free_monthly_reset_at)
           VALUES (?1, 0, ?2, 0, CURRENT_TIMESTAMP)`,
        )
        .bind(sellerId, freeBalance)
        .run();
      credits = { balance: 0, free_monthly_balance: freeBalance };
    }

    const currentBalance = Number(credits.balance || 0);
    const currentFreeBalance = Number(credits.free_monthly_balance || 0);
    const totalAvailable = currentBalance + currentFreeBalance;

    if (totalAvailable < creditCost) {
      return c.json({ error: "Insufficient credits", required: creditCost, available: totalAvailable }, 402);
    }

    // Deduct credits: free first
    const freeDeduct = Math.min(currentFreeBalance, creditCost);
    const paidDeduct = creditCost - freeDeduct;

    await db
      .prepare(
        `UPDATE seller_ai_credits SET balance = balance - ?1, free_monthly_balance = free_monthly_balance - ?2, total_used = total_used + ?3 WHERE seller_id = ?4`,
      )
      .bind(paidDeduct, freeDeduct, creditCost, sellerId)
      .run();

    // Use OpenAI gpt-image-1 to remove background
    const kv = (c.env as Record<string, unknown>).KV as KVNamespace | undefined;
    const slot = await waitForApiSlot("openai", 30000, kv);
    if (!slot.allowed) {
      return c.json({ error: "API rate limit reached. Please try again in a few seconds." }, 429);
    }

    const formData = new FormData();
    const blob = new Blob([Uint8Array.from(atob(body.imageData), (ch) => ch.charCodeAt(0))], { type: "image/png" });
    formData.append("image", blob, "image.png");
    formData.append("model", "gpt-image-1");
    formData.append("prompt", "Remove the background from this image completely. Make the background fully transparent. Keep only the main subject with clean edges. Output as a transparent PNG.");
    formData.append("size", "1024x1536");
    formData.append("response_format", "b64_json");
    formData.append("background", "transparent");

    const response = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { "Authorization": `Bearer ${config.openai_api_key}` },
      body: formData,
    });

    const refundBgCredits = () =>
      db.prepare(
        `UPDATE seller_ai_credits SET balance = balance + ?1, free_monthly_balance = free_monthly_balance + ?2, total_used = total_used - ?3 WHERE seller_id = ?4`,
      ).bind(paidDeduct, freeDeduct, creditCost, sellerId).run();

    if (!response.ok) {
      await refundBgCredits();
      const errText = await response.text();
      console.error("[ai:remove-bg] OpenAI error:", errText);
      return c.json({ error: "Background removal failed. Credits have been refunded." }, 502);
    }

    const result = (await response.json()) as { data?: Array<{ b64_json?: string }> };
    const imageData = result.data?.[0]?.b64_json;
    if (!imageData) {
      await refundBgCredits();
      return c.json({ error: "No image data returned. Credits have been refunded." }, 502);
    }

    // Store in R2 if available
    const r2 = (c.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;
    let imageUrl: string | null = null;
    if (r2) {
      const key = `ai-bg-removed/${sellerId}/${crypto.randomUUID()}.png`;
      const imgBuffer = Uint8Array.from(atob(imageData), (ch) => ch.charCodeAt(0));
      await r2.put(key, imgBuffer, { httpMetadata: { contentType: "image/png" } });
      const apiBase = c.env.API_BASE_URL || "";
      imageUrl = `${apiBase}/assets/${key}`;
    }

    return c.json({
      imageData,
      imageUrl,
      creditsUsed: creditCost,
      creditsRemaining: totalAvailable - creditCost,
    });
  } catch (err) {
    console.error("[ai:remove-bg] Error:", err);
    return c.json({ error: "Background removal failed" }, 500);
  }
});

/* ------------------------------------------------------------------ */
/*  Seller: check API queue status                                      */
/* ------------------------------------------------------------------ */
aiGenerationRouter.get("/seller/ai/queue-status", async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const kv = (c.env as Record<string, unknown>).KV as KVNamespace | undefined;
  const bucket = Math.floor(Date.now() / 60000);
  const providers = ["openai", "anthropic", "gemini"];
  const status: Record<string, { used: number; limit: number; available: number }> = {};

  for (const provider of providers) {
    const limit = PROVIDER_LIMITS[provider] || 100;
    let used = 0;
    if (kv) {
      const val = await kv.get(`api_global:${provider}:${bucket}`).catch(() => null);
      used = val ? parseInt(val, 10) : 0;
    } else {
      used = globalApiCounters.get(`api_global:${provider}:${bucket}`) || 0;
    }
    status[provider] = { used, limit, available: Math.max(0, limit - used) };
  }

  return c.json({ status });
});

/* ------------------------------------------------------------------ */
/*  Seller: purchase credit pack                                       */
/* ------------------------------------------------------------------ */
aiGenerationRouter.post("/seller/ai/credits/purchase", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  if (!(await checkRateLimit(`ai-purchase:${user.id}`, 5))) {
    return c.json({ error: "Too many purchase attempts. Please wait." }, 429);
  }
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const sellerId = await resolveSellerIdForAi(user, db);

  const body = await c.req.json() as { packId?: string };
  const { packId } = body;

  if (!packId) {
    return c.json({ error: "packId is required" }, 400);
  }

  const config = await loadAiConfig(db, c.env as Partial<Env>);
  const pack = config.credit_packs.find((p) => p.id === packId);

  if (!pack) {
    return c.json({ error: "Credit pack not found" }, 404);
  }

  const purchaseId = crypto.randomUUID();
  const paymentRef = `AICRED-${purchaseId.slice(0, 8).toUpperCase()}`;

  // Create purchase record as pending
  await db
    .prepare(
      `INSERT INTO ai_credit_purchases (id, seller_id, pack_name, pack_id, credits, amount_zar, payment_ref, status, purchased_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'pending', CURRENT_TIMESTAMP)`,
    )
    .bind(purchaseId, sellerId, pack.name, pack.id, pack.credits, pack.price_zar, paymentRef)
    .run();

  const siteCode = c.env.OZOW_SITE_CODE;
  const privateKey = c.env.OZOW_PRIVATE_KEY;
  const apiBase = c.env.API_BASE_URL || "https://zomieks-api.workers.dev";
  const siteBase = c.env.SITE_BASE_URL || "https://www.zomieks.com";
  const isTest = c.env.OZOW_IS_TEST !== "false" ? "true" : "false";

  if (siteCode && privateKey) {
    // Real Ozow payment — return form_post to redirect seller to Ozow
    const formFields = await buildOzowPaymentForm(
      {
        SiteCode: siteCode,
        CountryCode: "ZA",
        CurrencyCode: "ZAR",
        Amount: pack.price_zar.toFixed(2),
        TransactionReference: paymentRef,
        BankReference: `Credits-${pack.name}`,
        Optional1: sellerId,
        Optional2: purchaseId,
        Optional3: pack.id,
        CancelUrl: `${siteBase}/dashboard/credits?cancelled=1`,
        ErrorUrl: `${siteBase}/dashboard/credits?error=1`,
        SuccessUrl: `${siteBase}/dashboard/credits?success=1&purchaseId=${purchaseId}`,
        NotifyUrl: `${apiBase}/payments/ozow/credits-webhook`,
        IsTest: isTest,
      },
      privateKey,
    );
    return c.json({
      method: "form_post",
      action: "https://pay.ozow.com/",
      fields: formFields,
      purchaseId,
      paymentRef,
    });
  }

  // Production guard: block simulated payments in production
  const siteUrl = ((c.env as Record<string, unknown>).SITE_BASE_URL as string) || "";
  if (siteUrl.includes("zomieks.com")) {
    return c.json({ error: "Payment gateway not configured. Please contact support." }, 503);
  }

  // DEV / no credentials: activate immediately
  try {
    await db.prepare("UPDATE ai_credit_purchases SET status = 'paid', paid_at = CURRENT_TIMESTAMP WHERE id = ?1").bind(purchaseId).run();
  } catch {
    await db.prepare("UPDATE ai_credit_purchases SET status = 'paid' WHERE id = ?1").bind(purchaseId).run();
  }

  const existing = await db
    .prepare("SELECT balance FROM seller_ai_credits WHERE seller_id = ?1")
    .bind(sellerId)
    .first<Record<string, unknown>>();

  let newBalance: number;
  if (existing) {
    newBalance = Number(existing.balance || 0) + pack.credits;
    await db.prepare("UPDATE seller_ai_credits SET balance = ?1 WHERE seller_id = ?2").bind(newBalance, sellerId).run();
  } else {
    newBalance = pack.credits;
    await db
      .prepare(`INSERT INTO seller_ai_credits (seller_id, balance, free_monthly_balance, total_used) VALUES (?1, ?2, 0, 0)`)
      .bind(sellerId, newBalance)
      .run();
  }

  await addLedgerEntry(db, {
    sellerId,
    type: "credit_purchase",
    amount: -pack.price_zar,
    referenceType: "credit_purchase",
    referenceId: purchaseId,
    description: `AI credit pack: ${pack.name} (${pack.credits} credits) — R${pack.price_zar.toFixed(2)} [DEV]`,
  });

  console.warn("[ai-generation:credits] OZOW credentials not configured — returning simulated payment");
  return c.json({ method: "simulated", ok: true, creditsAdded: pack.credits, newBalance });
});

/* ------------------------------------------------------------------ */
/*  Seller: activate credit purchase after Ozow redirect               */
/*  (Ozow sandbox/test mode doesn't always send webhooks, so the      */
/*   frontend calls this after returning from a successful payment)    */
/* ------------------------------------------------------------------ */
aiGenerationRouter.post("/seller/ai/credits/activate", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  if (!(await checkRateLimit(`ai-activate:${user.id}`, 10))) {
    return c.json({ error: "Too many activation attempts. Please wait." }, 429);
  }
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const sellerId = await resolveSellerIdForAi(user, db);
  const body = await c.req.json() as { purchaseId?: string };
  const { purchaseId } = body;

  if (!purchaseId) return c.json({ error: "purchaseId is required" }, 400);

  // Find the purchase — must belong to this seller and still be pending
  const purchase = await db
    .prepare("SELECT id, seller_id, pack_name, credits, amount_zar, status FROM ai_credit_purchases WHERE id = ?1 AND seller_id = ?2")
    .bind(purchaseId, sellerId)
    .first<Record<string, unknown>>();

  if (!purchase) return c.json({ error: "Purchase not found" }, 404);

  if (String(purchase.status) === "paid") {
    // Already activated — just return current balance
    const bal = await db.prepare("SELECT balance, free_monthly_balance FROM seller_ai_credits WHERE seller_id = ?1").bind(sellerId).first<Record<string, unknown>>();
    return c.json({ ok: true, alreadyActivated: true, balance: Number(bal?.balance || 0) + Number(bal?.free_monthly_balance || 0) });
  }

  if (String(purchase.status) !== "pending") {
    return c.json({ error: `Purchase status is '${purchase.status}', cannot activate` }, 400);
  }

  const credits = Number(purchase.credits);
  const amountZar = Number(purchase.amount_zar);
  const packName = String(purchase.pack_name || purchaseId);

  // Mark as paid
  try {
    await db.prepare("UPDATE ai_credit_purchases SET status = 'paid', paid_at = CURRENT_TIMESTAMP WHERE id = ?1").bind(purchaseId).run();
  } catch {
    await db.prepare("UPDATE ai_credit_purchases SET status = 'paid' WHERE id = ?1").bind(purchaseId).run();
  }

  // Credit the balance
  const existing = await db.prepare("SELECT balance FROM seller_ai_credits WHERE seller_id = ?1").bind(sellerId).first<Record<string, unknown>>();
  let newBalance: number;
  if (existing) {
    newBalance = Number(existing.balance || 0) + credits;
    await db.prepare("UPDATE seller_ai_credits SET balance = ?1, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2").bind(newBalance, sellerId).run();
  } else {
    newBalance = credits;
    await db.prepare("INSERT INTO seller_ai_credits (seller_id, balance, free_monthly_balance, total_used) VALUES (?1, ?2, 0, 0)").bind(sellerId, newBalance).run();
  }

  await addLedgerEntry(db, {
    sellerId,
    type: "credit_purchase",
    amount: -amountZar,
    referenceType: "credit_purchase",
    referenceId: purchaseId,
    description: `AI credit pack: ${packName} (${credits} credits) — R${amountZar.toFixed(2)}`,
  });

  // Get total balance including free credits
  const totalBal = await db.prepare("SELECT balance, free_monthly_balance FROM seller_ai_credits WHERE seller_id = ?1").bind(sellerId).first<Record<string, unknown>>();
  const totalBalance = Number(totalBal?.balance || 0) + Number(totalBal?.free_monthly_balance || 0);

  console.log(`[AI Credits activate] Credited ${credits} to seller ${sellerId}, new balance ${newBalance}`);
  return c.json({ ok: true, creditsAdded: credits, balance: totalBalance });
});

/* ------------------------------------------------------------------ */
/*  Serve AI-generated images from R2                                   */
/* ------------------------------------------------------------------ */
aiGenerationRouter.get("/ai-images/:id", async (c) => {
  const id = c.req.param("id");
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const row = await db
    .prepare("SELECT seller_id, format FROM ai_generation_log WHERE id = ?1 AND status = 'success'")
    .bind(id)
    .first<{ seller_id: string; format: string }>();
  if (!row) return c.json({ error: "Not found" }, 404);

  const bucket = (c.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;
  if (!bucket) return c.json({ error: "Storage not configured" }, 503);

  const ext = (row.format === "svg" || row.format === "image/svg+xml") ? "svg" : "png";
  const r2Key = `ai-generations/${row.seller_id}/${id}.${ext}`;
  const object = await bucket.get(r2Key);
  if (!object?.body) return c.json({ error: "Image not found in storage" }, 404);

  const contentType = ext === "svg" ? "image/svg+xml" : "image/png";
  return new Response(object.body, {
    headers: {
      "content-type": contentType,
      "cache-control": "public, max-age=31536000, immutable",
      "access-control-allow-origin": "*",
    },
  });
});

/* ------------------------------------------------------------------ */
/*  Seller: generation history                                         */
/* ------------------------------------------------------------------ */
aiGenerationRouter.get("/seller/ai/history", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const sellerId = await resolveSellerIdForAi(user, db);

  const rows = await db
    .prepare(
      `SELECT id, model_id, model_label, prompt, status, credits_used, cost_usd, format, error_message, image_url, created_at
       FROM ai_generation_log
       WHERE seller_id = ?1
       ORDER BY created_at DESC
       LIMIT 50`,
    )
    .bind(sellerId)
    .all();

  // Return relative /ai-images/ paths — frontend resolves through API proxy
  return c.json({
    history: (rows.results || []).map((r: Record<string, unknown>) => ({
      id: r.id,
      modelId: r.model_id,
      modelLabel: r.model_label,
      prompt: r.prompt,
      status: r.status,
      creditsUsed: Number(r.credits_used || 0),
      costUsd: Number(r.cost_usd || 0),
      format: r.format,
      errorMessage: r.error_message,
      imageUrl: r.image_url || null,
      createdAt: r.created_at,
    })),
  });
});

/* ------------------------------------------------------------------ */
/*  Admin: get AI config                                               */
/* ------------------------------------------------------------------ */
aiGenerationRouter.get("/admin/ai/config", async (c) => {
  const roleErr = requireRole(c, ["admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const config = await loadAiConfig(db, c.env as Partial<Env>);

  return c.json({ config });
});

/* ------------------------------------------------------------------ */
/*  Admin: update AI config                                            */
/* ------------------------------------------------------------------ */
aiGenerationRouter.put("/admin/ai/config", async (c) => {
  const roleErr = requireRole(c, ["admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  try {
    const config = await c.req.json() as AiConfig;

    await db
      .prepare(
        `INSERT INTO sys_settings (key, value, updated_at)
         VALUES ('ai_config', ?1, CURRENT_TIMESTAMP)
         ON CONFLICT(key) DO UPDATE SET value = ?1, updated_at = CURRENT_TIMESTAMP`,
      )
      .bind(JSON.stringify(config))
      .run();

    return c.json({ ok: true });
  } catch (err: unknown) {
    console.error("Failed to save AI config:", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error: `Failed to save AI config: ${message}` }, 500);
  }
});

/* ------------------------------------------------------------------ */
/*  Admin: AI usage analytics                                          */
/* ------------------------------------------------------------------ */
aiGenerationRouter.get("/admin/ai/usage", async (c) => {
  const roleErr = requireRole(c, ["admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const config = await loadAiConfig(db, c.env as Partial<Env>);

  // Total generations all time
  const allTime = await db
    .prepare(
      `SELECT COUNT(*) as total_generations,
              COALESCE(SUM(credits_used), 0) as total_credits,
              COALESCE(SUM(cost_usd), 0) as total_cost_usd
       FROM ai_generation_log WHERE status = 'success'`,
    )
    .first<Record<string, unknown>>();

  // Last 7 days
  const last7 = await db
    .prepare(
      `SELECT COUNT(*) as total_generations,
              COALESCE(SUM(credits_used), 0) as total_credits,
              COALESCE(SUM(cost_usd), 0) as total_cost_usd
       FROM ai_generation_log WHERE status = 'success' AND created_at >= datetime('now', '-7 days')`,
    )
    .first<Record<string, unknown>>();

  // Last 30 days
  const last30 = await db
    .prepare(
      `SELECT COUNT(*) as total_generations,
              COALESCE(SUM(credits_used), 0) as total_credits,
              COALESCE(SUM(cost_usd), 0) as total_cost_usd
       FROM ai_generation_log WHERE status = 'success' AND created_at >= datetime('now', '-30 days')`,
    )
    .first<Record<string, unknown>>();

  // Total revenue from credit purchases
  const revenue = await db
    .prepare(
      `SELECT COALESCE(SUM(amount_zar), 0) as total_revenue_zar
       FROM ai_credit_purchases WHERE status = 'paid'`,
    )
    .first<Record<string, unknown>>();

  // Top models by usage
  const topModels = await db
    .prepare(
      `SELECT model_id, model_label, COUNT(*) as usage_count, COALESCE(SUM(credits_used), 0) as total_credits, COALESCE(SUM(cost_usd), 0) as total_cost
       FROM ai_generation_log WHERE status = 'success'
       GROUP BY model_id
       ORDER BY usage_count DESC
       LIMIT 10`,
    )
    .all();

  // Recent generations
  const recent = await db
    .prepare(
      `SELECT id, seller_id, model_id, model_label, prompt, status, credits_used, cost_usd, format, created_at
       FROM ai_generation_log
       ORDER BY created_at DESC
       LIMIT 20`,
    )
    .all();

  const totalCostUsd = Number(allTime?.total_cost_usd || 0);
  const totalCostZar = totalCostUsd * config.usd_to_zar_rate;
  const totalRevenueZar = Number(revenue?.total_revenue_zar || 0);
  const profitZar = totalRevenueZar - totalCostZar;

  return c.json({
    allTime: {
      totalGenerations: Number(allTime?.total_generations || 0),
      totalCreditsUsed: Number(allTime?.total_credits || 0),
      totalCostUsd,
      totalCostZar: Math.round(totalCostZar * 100) / 100,
    },
    last7Days: {
      totalGenerations: Number(last7?.total_generations || 0),
      totalCreditsUsed: Number(last7?.total_credits || 0),
      totalCostUsd: Number(last7?.total_cost_usd || 0),
    },
    last30Days: {
      totalGenerations: Number(last30?.total_generations || 0),
      totalCreditsUsed: Number(last30?.total_credits || 0),
      totalCostUsd: Number(last30?.total_cost_usd || 0),
    },
    revenue: {
      totalRevenueZar,
      totalCostZar: Math.round(totalCostZar * 100) / 100,
      profitZar: Math.round(profitZar * 100) / 100,
    },
    topModels: (topModels.results || []).map((r: Record<string, unknown>) => ({
      modelId: r.model_id,
      modelLabel: r.model_label,
      usageCount: Number(r.usage_count),
      totalCredits: Number(r.total_credits),
      totalCostUsd: Number(r.total_cost),
    })),
    recentGenerations: (recent.results || []).map((r: Record<string, unknown>) => ({
      id: r.id,
      sellerId: r.seller_id,
      modelId: r.model_id,
      modelLabel: r.model_label,
      prompt: r.prompt,
      status: r.status,
      creditsUsed: Number(r.credits_used || 0),
      costUsd: Number(r.cost_usd || 0),
      format: r.format,
      createdAt: r.created_at,
    })),
  });
});

/* ------------------------------------------------------------------ */
/*  Helper: refund credits on API failure                              */
/* ------------------------------------------------------------------ */
async function refundCredits(
  db: D1Database,
  sellerId: string,
  freeDeduct: number,
  paidDeduct: number,
  totalCredits: number,
): Promise<void> {
  await db
    .prepare(
      `UPDATE seller_ai_credits
       SET balance = balance + ?1, free_monthly_balance = free_monthly_balance + ?2, total_used = total_used - ?3
       WHERE seller_id = ?4`,
    )
    .bind(paidDeduct, freeDeduct, totalCredits, sellerId)
    .run();
}

/* ------------------------------------------------------------------ */
/*  Helper: log generation attempt                                     */
/* ------------------------------------------------------------------ */
async function logGeneration(
  db: D1Database,
  logId: string,
  sellerId: string,
  model: AiModel,
  prompt: string,
  status: "success" | "error",
  costUsd: number | null,
  errorMessage: string | null,
  imageUrl?: string | null,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO ai_generation_log (id, seller_id, model, provider, prompt, credits_used, cost_usd, cost_zar, quality, status, error_message, model_id, model_label, format, image_url, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, CURRENT_TIMESTAMP)`,
    )
    .bind(
      logId,
      sellerId,
      model.model,         // model name (e.g. "gpt-image-1")
      model.provider,      // provider (e.g. "openai")
      prompt,
      model.credits,
      costUsd || 0,
      (costUsd || 0) * 16.30, // approximate ZAR
      model.quality || "medium",
      status,
      errorMessage,
      model.id,            // model_id (e.g. "gpt-image-mini")
      model.label,
      model.provider === "anthropic" ? "svg" : "png",
      imageUrl || null,
    )
    .run();
}

/* ------------------------------------------------------------------ */
/*  Ozow webhook: credit pack payment confirmed                        */
/* ------------------------------------------------------------------ */
aiGenerationRouter.post("/payments/ozow/credits-webhook", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "DB not configured" }, 503);

  // Parse form-urlencoded or JSON
  let rawPayload: Record<string, unknown>;
  const contentType = c.req.header("content-type") || "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(await c.req.text());
    rawPayload = {};
    params.forEach((v, k) => { (rawPayload as Record<string, string>)[k] = v; });
  } else {
    rawPayload = await c.req.json() as Record<string, unknown>;
  }

  const norm = normaliseWebhookPayload(rawPayload);

  // Verify Ozow SHA-512 hash
  const privateKey = c.env.OZOW_PRIVATE_KEY;
  if (privateKey) {
    const hashValid = await verifyPaymentWebhookHash(rawPayload, privateKey);
    if (!hashValid) {
      console.error("[AI Credits webhook] Invalid Ozow hash");
      return c.json({ error: "Invalid signature" }, 403);
    }
  }

  // Idempotency
  const idempotencyKey = `credits:${norm.transactionReference}:${norm.status}`;
  const alreadyProcessed = await db
    .prepare("SELECT idempotency_key FROM webhook_processed WHERE idempotency_key = ?1")
    .bind(idempotencyKey)
    .first();
  if (alreadyProcessed) return c.json({ ok: true, status: "already_processed" });

  // Extract purchaseId from Optional2
  const purchaseId = norm.optional2;
  if (!purchaseId) return c.json({ error: "Missing purchaseId in Optional2" }, 400);

  const purchase = await db
    .prepare("SELECT id, seller_id, pack_name, credits, amount_zar, pack_id, status FROM ai_credit_purchases WHERE id = ?1")
    .bind(purchaseId)
    .first<Record<string, unknown>>();

  if (!purchase) return c.json({ error: "Purchase not found" }, 404);

  const ozowStatus = norm.status.toLowerCase();

  if (ozowStatus === "complete" && String(purchase.status) === "pending") {
    const sellerId = String(purchase.seller_id);
    const credits = Number(purchase.credits);
    const amountZar = Number(purchase.amount_zar);
    const packName = String(purchase.pack_name || purchase.pack_id || purchaseId);

    // Mark purchase as paid (use simple UPDATE without paid_at if column doesn't exist yet)
    try {
      await db.prepare("UPDATE ai_credit_purchases SET status = 'paid', paid_at = CURRENT_TIMESTAMP WHERE id = ?1").bind(purchaseId).run();
    } catch {
      // Fallback if paid_at column doesn't exist yet (pre-migration)
      await db.prepare("UPDATE ai_credit_purchases SET status = 'paid' WHERE id = ?1").bind(purchaseId).run();
    }

    // Credit the seller's balance
    const existing = await db.prepare("SELECT balance FROM seller_ai_credits WHERE seller_id = ?1").bind(sellerId).first<Record<string, unknown>>();
    let newBalance: number;
    if (existing) {
      newBalance = Number(existing.balance || 0) + credits;
      await db.prepare("UPDATE seller_ai_credits SET balance = ?1, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2").bind(newBalance, sellerId).run();
    } else {
      newBalance = credits;
      await db.prepare("INSERT INTO seller_ai_credits (seller_id, balance, free_monthly_balance, total_used) VALUES (?1, ?2, 0, 0)").bind(sellerId, newBalance).run();
    }

    await addLedgerEntry(db, {
      sellerId,
      type: "credit_purchase",
      amount: -amountZar,
      referenceType: "credit_purchase",
      referenceId: purchaseId,
      description: `AI credit pack: ${packName} (${credits} credits) — R${amountZar.toFixed(2)}`,
    });

    console.log(`[AI Credits webhook] Credited ${credits} to seller ${sellerId}, new balance ${newBalance}`);
  } else if (ozowStatus === "cancelled" || ozowStatus === "error") {
    await db.prepare("UPDATE ai_credit_purchases SET status = 'failed' WHERE id = ?1 AND status = 'pending'").bind(purchaseId).run();
    console.log(`[AI Credits webhook] Purchase ${purchaseId} ${ozowStatus}`);
  }

  // Record idempotency
  await db
    .prepare("INSERT OR IGNORE INTO webhook_processed (idempotency_key, endpoint, status_code, payload_json) VALUES (?1, ?2, 200, ?3)")
    .bind(idempotencyKey, "/payments/ozow/credits-webhook", JSON.stringify(rawPayload))
    .run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Seller: AI favorites (save/list/delete)                            */
/* ------------------------------------------------------------------ */
aiGenerationRouter.get("/seller/ai/favorites", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const sellerId = await resolveSellerIdForAi(user, db);
  const rows = await db
    .prepare("SELECT id, prompt, model_id, image_url, created_at FROM ai_favorites WHERE seller_id = ?1 ORDER BY created_at DESC LIMIT 50")
    .bind(sellerId)
    .all();

  return c.json({ favorites: rows.results || [] });
});

aiGenerationRouter.post("/seller/ai/favorites", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const sellerId = await resolveSellerIdForAi(user, db);
  const body = await c.req.json() as { prompt?: string; modelId?: string; imageUrl?: string };
  if (!body.prompt || !body.imageUrl) return c.json({ error: "prompt and imageUrl required" }, 400);

  const id = crypto.randomUUID();
  await db
    .prepare("INSERT INTO ai_favorites (id, seller_id, prompt, model_id, image_url, created_at) VALUES (?1,?2,?3,?4,?5,CURRENT_TIMESTAMP)")
    .bind(id, sellerId, body.prompt, body.modelId || "", body.imageUrl)
    .run();

  return c.json({ ok: true, id });
});

aiGenerationRouter.delete("/seller/ai/favorites/:id", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const sellerId = await resolveSellerIdForAi(user, db);
  await db.prepare("DELETE FROM ai_favorites WHERE id = ?1 AND seller_id = ?2").bind(c.req.param("id"), sellerId).run();
  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Seller: AI credit usage analytics                                  */
/* ------------------------------------------------------------------ */
aiGenerationRouter.get("/seller/ai/analytics", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const sellerId = await resolveSellerIdForAi(user, db);
  const config = await loadAiConfig(db, c.env as Partial<Env>);

  const today = await db
    .prepare("SELECT COUNT(*) as cnt, SUM(credits_used) as cr FROM ai_generation_log WHERE seller_id = ?1 AND date(created_at) = date('now') AND status = 'success'")
    .bind(sellerId).first<Record<string, unknown>>();

  const week = await db
    .prepare("SELECT COUNT(*) as cnt, SUM(credits_used) as cr FROM ai_generation_log WHERE seller_id = ?1 AND created_at > datetime('now', '-7 days') AND status = 'success'")
    .bind(sellerId).first<Record<string, unknown>>();

  const month = await db
    .prepare("SELECT COUNT(*) as cnt, SUM(credits_used) as cr FROM ai_generation_log WHERE seller_id = ?1 AND created_at > datetime('now', '-30 days') AND status = 'success'")
    .bind(sellerId).first<Record<string, unknown>>();

  const byModel = await db
    .prepare("SELECT model_label, COUNT(*) as cnt, SUM(credits_used) as cr FROM ai_generation_log WHERE seller_id = ?1 AND status = 'success' GROUP BY model_label ORDER BY cnt DESC")
    .bind(sellerId).all();

  const totalSpent = await db
    .prepare("SELECT SUM(amount_zar) as total FROM ai_credit_purchases WHERE seller_id = ?1 AND status = 'paid'")
    .bind(sellerId).first<Record<string, unknown>>();

  return c.json({
    today: { generations: Number(today?.cnt || 0), credits: Number(today?.cr || 0) },
    week: { generations: Number(week?.cnt || 0), credits: Number(week?.cr || 0) },
    month: { generations: Number(month?.cnt || 0), credits: Number(month?.cr || 0) },
    byModel: (byModel.results || []).map((r: Record<string, unknown>) => ({
      model: r.model_label, count: Number(r.cnt), credits: Number(r.cr),
    })),
    totalSpentZar: Number(totalSpent?.total || 0),
    avgCreditCostZar: config.credit_packs.length > 0
      ? Math.round((config.credit_packs.reduce((s, p) => s + p.price_zar / p.credits, 0) / config.credit_packs.length) * 100) / 100
      : 1.98,
  });
});

/* ------------------------------------------------------------------ */
/*  Seller: trending/popular prompts (anonymized, Feature #15)         */
/* ------------------------------------------------------------------ */
/* ---- Prompt Templates -------------------------------------------- */

const PROMPT_TEMPLATES = [
  { category: "Logos", templates: [
    { name: "Minimal Logo", prompt: "A clean, minimal logo design with simple geometric shapes and bold typography", style: "minimal", model: "gpt-image-1" },
    { name: "Vintage Badge", prompt: "A vintage badge-style logo with distressed textures, banner ribbon, and retro typography", style: "vintage", model: "gpt-image-1" },
    { name: "Mascot Logo", prompt: "A friendly cartoon mascot character, bold outlines, vibrant colors, suitable for a brand logo", style: "cartoon", model: "gpt-image-1-hd" },
  ]},
  { category: "Typography", templates: [
    { name: "Inspirational Quote", prompt: "Beautiful hand-lettered typography of an inspirational quote, decorative swirls and flourishes", style: "hand-lettered", model: "claude-sonnet-svg" },
    { name: "Bold Wordmark", prompt: "A bold, modern wordmark design with strong geometric letterforms and clean lines", style: "modern", model: "claude-haiku-svg" },
    { name: "Retro Lettering", prompt: "Retro 70s-style lettering with gradient colors, groovy curves, and vintage feel", style: "retro", model: "gpt-image-1" },
  ]},
  { category: "Illustrations", templates: [
    { name: "Anime Character", prompt: "An anime-style character illustration with dynamic pose, vibrant colors, and clean line art", style: "anime", model: "gpt-image-1-hd" },
    { name: "Cartoon Scene", prompt: "A fun cartoon illustration with bold outlines, flat colors, and playful composition", style: "cartoon", model: "gpt-image-1" },
    { name: "Realistic Art", prompt: "A photorealistic digital painting with detailed textures, dramatic lighting, and rich colors", style: "realistic", model: "gpt-image-1-hd" },
  ]},
  { category: "Patterns", templates: [
    { name: "Geometric Pattern", prompt: "A seamless geometric pattern with repeating shapes, modern colors, and clean symmetry", style: "geometric", model: "claude-haiku-svg" },
    { name: "Floral Design", prompt: "A beautiful floral arrangement with detailed flowers, leaves, and botanical elements", style: "watercolor", model: "gpt-image-1" },
    { name: "Abstract Art", prompt: "An abstract art composition with bold brush strokes, splashes of color, and dynamic movement", style: "abstract", model: "gpt-image-1" },
  ]},
];

aiGenerationRouter.get("/seller/ai/templates", async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  return c.json({ templates: PROMPT_TEMPLATES });
});

/* ---- Trending ---------------------------------------------------- */

aiGenerationRouter.get("/seller/ai/trending", async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  // Get popular prompts from last 7 days (anonymized, no seller info)
  const rows = await db
    .prepare(
      `SELECT prompt, model_label, COUNT(*) as use_count
       FROM ai_generation_log
       WHERE status = 'success' AND created_at > datetime('now', '-7 days')
       GROUP BY prompt
       HAVING use_count >= 2
       ORDER BY use_count DESC
       LIMIT 20`
    )
    .all();

  // Also get recent successful unique prompts for inspiration
  const recent = await db
    .prepare(
      `SELECT DISTINCT prompt, model_label
       FROM ai_generation_log
       WHERE status = 'success' AND created_at > datetime('now', '-24 hours')
       ORDER BY created_at DESC
       LIMIT 15`
    )
    .all();

  return c.json({
    trending: (rows.results || []).map((r: Record<string, unknown>) => ({
      prompt: r.prompt,
      model: r.model_label,
      count: Number(r.use_count),
    })),
    recent: (recent.results || []).map((r: Record<string, unknown>) => ({
      prompt: r.prompt,
      model: r.model_label,
    })),
  });
});

/* ------------------------------------------------------------------ */
/*  Admin: list AI credit purchases                                    */
/* ------------------------------------------------------------------ */
aiGenerationRouter.get("/admin/ai/credit-purchases", async (c) => {
  const roleErr = requireRole(c, ["admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const cursor = c.req.query("cursor");
  const status = c.req.query("status"); // paid, pending, failed
  const limit = 50;

  let query = `SELECT p.id, p.seller_id, p.pack_name, p.credits, p.amount_zar,
    p.payment_ref, p.status, p.purchased_at, p.paid_at,
    s.name AS seller_name, s.email AS seller_email
    FROM ai_credit_purchases p
    LEFT JOIN sellers s ON s.id = p.seller_id`;
  const binds: unknown[] = [];
  const conditions: string[] = [];

  if (status && status !== "all") {
    conditions.push(`p.status = ?${binds.length + 1}`);
    binds.push(status);
  }
  if (cursor) {
    conditions.push(`p.purchased_at < ?${binds.length + 1}`);
    binds.push(cursor);
  }

  if (conditions.length) query += ` WHERE ${conditions.join(" AND ")}`;
  query += ` ORDER BY p.purchased_at DESC LIMIT ${limit + 1}`;

  const rows = await db.prepare(query).bind(...binds).all();
  const results = rows.results || [];
  const hasMore = results.length > limit;
  const purchases = (hasMore ? results.slice(0, limit) : results) as Record<string, unknown>[];

  // Summary stats
  const stats = await db.prepare(
    `SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid_count,
      SUM(CASE WHEN status = 'paid' THEN amount_zar ELSE 0 END) AS total_revenue,
      SUM(CASE WHEN status = 'paid' THEN credits ELSE 0 END) AS total_credits_sold,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed_count
    FROM ai_credit_purchases`,
  ).first<Record<string, unknown>>();

  return c.json({
    purchases: purchases.map((p) => ({
      id: p.id,
      sellerId: p.seller_id,
      sellerName: p.seller_name || "Unknown",
      sellerEmail: p.seller_email || "",
      packName: p.pack_name,
      credits: Number(p.credits),
      amountZar: Number(p.amount_zar),
      paymentRef: p.payment_ref,
      status: p.status,
      purchasedAt: p.purchased_at,
      paidAt: p.paid_at,
    })),
    nextCursor: hasMore ? String(purchases[purchases.length - 1].purchased_at) : null,
    stats: {
      total: Number(stats?.total || 0),
      paidCount: Number(stats?.paid_count || 0),
      totalRevenue: Number(stats?.total_revenue || 0),
      totalCreditsSold: Number(stats?.total_credits_sold || 0),
      pendingCount: Number(stats?.pending_count || 0),
      failedCount: Number(stats?.failed_count || 0),
    },
  });
});
