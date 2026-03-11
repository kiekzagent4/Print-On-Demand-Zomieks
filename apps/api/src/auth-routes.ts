import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { mapProduct, requireDatabase } from "./db";
import { sendEmail, welcomeEmail, passwordResetEmail } from "./email";
import {
  hashPassword,
  verifyPassword,
  createJWT,
  createRefreshToken,
  verifyRefreshToken,
  checkRateLimit,
  isValidEmail,
  sanitizeText,
  auditLog,
  verifyTurnstile,
} from "./security";

type Env = {
  PLATFORM_FEE_PERCENT: string;
  DEFAULT_CURRENCY: string;
  WITHDRAWAL_MIN_ZAR?: string;
  OZOW_CALLBACK_SECRET?: string;
  OZOW_SITE_CODE?: string;
  OZOW_PRIVATE_KEY?: string;
  OZOW_API_KEY?: string;
  OZOW_IS_TEST?: string;
  API_BASE_URL?: string;
  SITE_BASE_URL?: string;
  JWT_SECRET?: string;
  RESEND_API_KEY?: string;
  ENABLE_DEV_HTTP_ROUTES?: string;
  TURNSTILE_SECRET_KEY?: string;
  DB?: D1Database;
  ASSETS?: R2Bucket;
  CONFIG_CACHE?: KVNamespace;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const authRoutesRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

authRoutesRouter.get("/auth/session", async (context) => {
  const user = getUserContext(context);

  // Validate the seller still exists in DB (catches stale sessions after DB reset)
  let isEmailVerified = false;
  if (user.role === "seller" && user.id !== "guest-user") {
    const database = requireDatabase(context);
    if (database) {
      const sellerRow = await database
        .prepare("SELECT id, is_email_verified FROM sellers WHERE id = ?1")
        .bind(user.id)
        .first<Record<string, unknown>>();
      if (!sellerRow) {
        return context.json({ error: "Account no longer exists. Please log out and register again.", valid: false }, 404);
      }
      isEmailVerified = !!sellerRow.is_email_verified;
    }
  }

  return context.json({
    user: { ...user, isEmailVerified },
    valid: true,
    saOnly: true
  });
});

/* ------------------------------------------------------------------ */
/* Auth: Seller register                                               */
/* ------------------------------------------------------------------ */
authRoutesRouter.post("/auth/register", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 3 registrations per IP per hour
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`register:${ip}`, 3, 60 * 60 * 1000, context.env.CONFIG_CACHE))) {
    return context.json({ error: "Too many requests. Please try again later." }, 429);
  }

  const body = (await context.req.json()) as {
    name: string;
    email: string;
    password: string;
    storeSlug: string;
    turnstileToken?: string;
  };

  // Verify Cloudflare Turnstile token (skipped if secret key not configured)
  const turnstileValid = await verifyTurnstile(
    body.turnstileToken,
    context.env.TURNSTILE_SECRET_KEY,
    context.req.header("cf-connecting-ip") || undefined,
  );
  if (!turnstileValid) {
    return context.json({ error: "Bot verification failed. Please try again." }, 403);
  }

  if (!body.name?.trim() || !body.email?.trim() || !body.storeSlug?.trim()) {
    return context.json({ error: "Name, email and store URL are required." }, 400);
  }

  if (!body.password || body.password.length < 8) {
    return context.json({ error: "Password must be at least 8 characters." }, 400);
  }
  if (!/[A-Z]/.test(body.password)) {
    return context.json({ error: "Password must contain at least one uppercase letter." }, 400);
  }
  if (!/[0-9]/.test(body.password)) {
    return context.json({ error: "Password must contain at least one number." }, 400);
  }

  const email = body.email.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return context.json({ error: "Please enter a valid email address." }, 400);
  }

  const name = sanitizeText(body.name.trim());
  const slug = body.storeSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (slug.length < 3 || slug.length > 40) {
    return context.json({ error: "Store URL must be 3-40 characters (letters, numbers, hyphens)." }, 400);
  }

  // Check slug uniqueness
  const existing = await database
    .prepare("SELECT id FROM sellers WHERE store_slug = ?1")
    .bind(slug)
    .first();
  if (existing) {
    return context.json({ error: "That store URL is already taken." }, 409);
  }

  // Check email uniqueness
  const emailExists = await database
    .prepare("SELECT id FROM sellers WHERE email = ?1")
    .bind(email)
    .first();
  if (emailExists) {
    return context.json({ error: "An account with this email already exists." }, 409);
  }

  // Hash password
  const passwordHash = await hashPassword(body.password);

  const id = crypto.randomUUID();

  await database
    .prepare(
      `INSERT INTO sellers (id, email, role, name, store_slug, password_hash)
       VALUES (?1, ?2, 'seller', ?3, ?4, ?5)`
    )
    .bind(id, email, name, slug, passwordHash)
    .run();

  // Auto-create free subscription
  await database
    .prepare(
      `INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit)
       VALUES (?1, 'free', 'active', 'monthly', 0, 5)`
    )
    .bind(id)
    .run();

  // Auto-create default storefront settings so the store page works immediately
  await database
    .prepare(
      `INSERT OR IGNORE INTO storefront_settings (seller_id, menu_json, banner_json, products_json, footer_json)
       VALUES (?1, ?2, ?3, ?4, ?5)`
    )
    .bind(
      id,
      JSON.stringify({ title: name, links: ["Home", "Products", "Track Order"] }),
      JSON.stringify({ heading: "Welcome to " + name + "!", imageUrl: null }),
      JSON.stringify({ layout: "grid", showReviews: false }),
      JSON.stringify({ trackOrderEnabled: true, socialLinks: [], layoutBgColor: "#111827", layoutTextColor: "#ffffff" })
    )
    .run();

  // Issue JWT + refresh token
  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);
  const token = await createJWT({ sub: id, role: "seller", email, name, storeSlug: slug }, jwtSecret);
  const refreshToken = await createRefreshToken({ sub: id, role: "seller" }, jwtSecret);

  // Send welcome email (fire and forget)
  const welcome = welcomeEmail(name);
  welcome.to = email;
  sendEmail(welcome, context.env.RESEND_API_KEY).catch((err) => console.error("[auth:register] welcome email failed:", err?.message || err));

  return context.json({
    user: { id, email, role: "seller", name, storeSlug: slug },
    token,
    refreshToken,
  }, 201);
});

/* ------------------------------------------------------------------ */
/* Auth: Seller login                                                  */
/* ------------------------------------------------------------------ */
authRoutesRouter.post("/auth/login", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 5 login attempts per IP per 15 minutes
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`login:${ip}`, 5, 15 * 60 * 1000, context.env.CONFIG_CACHE))) {
    return context.json({ error: "Too many login attempts. Please wait 15 minutes." }, 429);
  }

  const body = (await context.req.json()) as { email: string; password: string; turnstileToken?: string };

  // Verify Cloudflare Turnstile token (skipped if secret key not configured)
  const turnstileValid = await verifyTurnstile(
    body.turnstileToken,
    context.env.TURNSTILE_SECRET_KEY,
    context.req.header("cf-connecting-ip") || undefined,
  );
  if (!turnstileValid) {
    return context.json({ error: "Bot verification failed. Please try again." }, 403);
  }

  if (!body.email?.trim()) {
    return context.json({ error: "Email is required." }, 400);
  }

  const seller = await database
    .prepare("SELECT id, email, name, store_slug, password_hash FROM sellers WHERE email = ?1")
    .bind(body.email.trim().toLowerCase())
    .first<Record<string, unknown>>();

  if (!seller) {
    return context.json({ error: "Invalid email or password." }, 401);
  }

  // Verify password if hash exists, otherwise allow first-login auto-hash
  const storedHash = seller.password_hash ? String(seller.password_hash) : null;
  if (storedHash) {
    if (!body.password) {
      return context.json({ error: "Password is required." }, 400);
    }
    const valid = await verifyPassword(body.password, storedHash);
    if (!valid) {
      return context.json({ error: "Invalid email or password." }, 401);
    }
  } else if (body.password) {
    // No hash stored yet — auto-hash on first login (dev seed compat)
    const hashed = await hashPassword(body.password);
    await database
      .prepare("UPDATE sellers SET password_hash = ?1 WHERE id = ?2")
      .bind(hashed, String(seller.id))
      .run();
  }

  const userData = {
    id: String(seller.id),
    email: String(seller.email),
    role: "seller" as const,
    name: String(seller.name || seller.email),
    storeSlug: seller.store_slug ? String(seller.store_slug) : undefined,
  };

  // Issue JWT + refresh token
  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);
  const token = await createJWT(
    { sub: userData.id, role: "seller", email: userData.email, name: userData.name, storeSlug: userData.storeSlug },
    jwtSecret,
  );
  const refreshToken = await createRefreshToken({ sub: userData.id, role: "seller" }, jwtSecret);

  return context.json({ user: userData, token, refreshToken });
});

/* ------------------------------------------------------------------ */
/* Auth: Forgot / Reset Password                                      */
/* ------------------------------------------------------------------ */
authRoutesRouter.post("/auth/forgot-password", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const body = (await context.req.json()) as { email?: string };
  if (!body.email?.trim()) {
    return context.json({ error: "Email is required." }, 400);
  }

  const email = body.email.trim().toLowerCase();
  const seller = await database
    .prepare("SELECT id, name FROM sellers WHERE email = ?1")
    .bind(email)
    .first<{ id: string; name: string }>();

  if (seller) {
    const token = crypto.randomUUID();
    const expires = new Date(Date.now() + 1000 * 60 * 60).toISOString(); // 1 hour

    await database
      .prepare("UPDATE sellers SET reset_token = ?1, reset_token_expires = ?2 WHERE id = ?3")
      .bind(token, expires, seller.id)
      .run();

    const resetUrl = `https://zomieks.co.za/reset-password?token=${token}`;
    const resetEmail = passwordResetEmail(seller.name || "there", resetUrl);
    resetEmail.to = email;
    sendEmail(resetEmail, context.env.RESEND_API_KEY).catch((err) => console.error("[auth:password-reset] email failed:", err?.message || err));
  }

  return context.json({ ok: true, message: "If that email is registered, we've sent a reset link." });
});

authRoutesRouter.post("/auth/reset-password", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const body = (await context.req.json()) as { token?: string; newPassword?: string };
  if (!body.token || !body.newPassword || body.newPassword.length < 8) {
    return context.json({ error: "Invalid token or password too short (min 8 chars)." }, 400);
  }
  if (!/[A-Z]/.test(body.newPassword)) {
    return context.json({ error: "Password must contain at least one uppercase letter." }, 400);
  }
  if (!/[0-9]/.test(body.newPassword)) {
    return context.json({ error: "Password must contain at least one number." }, 400);
  }

  const seller = await database
    .prepare("SELECT id FROM sellers WHERE reset_token = ?1 AND reset_token_expires > CURRENT_TIMESTAMP")
    .bind(body.token)
    .first<Record<string, unknown>>();

  if (!seller) {
    return context.json({ error: "Invalid or expired token." }, 400);
  }

  const passwordHash = await hashPassword(body.newPassword);

  await database
    .prepare("UPDATE sellers SET password_hash = ?1, reset_token = NULL, reset_token_expires = NULL WHERE id = ?2")
    .bind(passwordHash, seller.id)
    .run();

  return context.json({ ok: true, message: "Password has been reset successfully." });
});

/* ------------------------------------------------------------------ */
/* Auth: Admin login (separate, with passphrase)                       */
/* ------------------------------------------------------------------ */
authRoutesRouter.post("/admin/auth/login", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 5 admin login attempts per IP per minute
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`admin-login:${ip}`, 5, 60_000, context.env.CONFIG_CACHE))) {
    return context.json({ error: "Too many login attempts. Please wait." }, 429);
  }

  const body = (await context.req.json()) as { email: string; passphrase: string };
  if (!body.email?.trim() || !body.passphrase?.trim()) {
    return context.json({ error: "Email and passphrase are required." }, 400);
  }

  // Try hashed passphrase first, fall back to plain text for migration
  const admin = await database
    .prepare("SELECT id, email, passphrase, passphrase_hash FROM admin_users WHERE email = ?1")
    .bind(body.email.trim().toLowerCase())
    .first<Record<string, unknown>>();

  if (!admin) {
    return context.json({ error: "Invalid admin credentials." }, 401);
  }

  let authenticated = false;
  const storedHash = admin.passphrase_hash ? String(admin.passphrase_hash) : null;
  if (storedHash) {
    authenticated = await verifyPassword(body.passphrase, storedHash);
  } else {
    // Auto-migrate: verify against plaintext passphrase, then hash and store
    const plaintext = admin.passphrase ? String(admin.passphrase) : null;
    if (plaintext && plaintext === body.passphrase) {
      authenticated = true;
      // Hash the passphrase and persist so plaintext is never needed again
      const hashed = await hashPassword(body.passphrase);
      await database
        .prepare("UPDATE admin_users SET passphrase_hash = ?1, passphrase = '' WHERE id = ?2")
        .bind(hashed, String(admin.id))
        .run();
    }
  }

  if (!authenticated) {
    return context.json({ error: "Invalid admin credentials." }, 401);
  }

  // Issue JWT + refresh token
  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);
  const token = await createJWT(
    { sub: String(admin.id), role: "admin", email: String(admin.email), name: "Admin" },
    jwtSecret,
  );
  const refreshToken = await createRefreshToken({ sub: String(admin.id), role: "admin" }, jwtSecret);

  // Audit log
  await auditLog(database, String(admin.id), "admin_login", "admin", String(admin.id));

  return context.json({
    user: {
      id: String(admin.id),
      email: String(admin.email),
      role: "admin",
      name: String(admin.name || "Admin"),
    },
    token,
    refreshToken,
  });
});

/* ------------------------------------------------------------------ */
/* Auth: Refresh token endpoint                                        */
/* ------------------------------------------------------------------ */
authRoutesRouter.post("/auth/refresh", async (context) => {
  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);

  const body = (await context.req.json()) as { refreshToken: string };
  if (!body.refreshToken) {
    return context.json({ error: "Refresh token is required." }, 400);
  }

  const payload = await verifyRefreshToken(body.refreshToken, jwtSecret);
  if (!payload) {
    return context.json({ error: "Invalid or expired refresh token." }, 401);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  // Look up the user to get full profile for the new access token
  if (payload.role === "admin") {
    const admin = await database
      .prepare("SELECT id, email FROM admin_users WHERE id = ?1")
      .bind(payload.sub)
      .first<Record<string, unknown>>();
    if (!admin) return context.json({ error: "User not found." }, 401);

    const token = await createJWT(
      { sub: String(admin.id), role: "admin", email: String(admin.email), name: "Admin" },
      jwtSecret,
    );
    return context.json({ token });
  }

  // Seller refresh
  const seller = await database
    .prepare("SELECT id, email, name, store_slug FROM sellers WHERE id = ?1")
    .bind(payload.sub)
    .first<Record<string, unknown>>();
  if (!seller) return context.json({ error: "User not found." }, 401);

  const token = await createJWT(
    {
      sub: String(seller.id),
      role: "seller",
      email: String(seller.email),
      name: String(seller.name || seller.email),
      storeSlug: seller.store_slug ? String(seller.store_slug) : undefined,
    },
    jwtSecret,
  );
  return context.json({ token });
});

/* ------------------------------------------------------------------ */
/* Auth: Check slug availability                                       */
/* ------------------------------------------------------------------ */
authRoutesRouter.get("/auth/check-slug/:slug", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const slug = context.req.param("slug").toLowerCase().replace(/[^a-z0-9-]/g, "");
  const existing = await database
    .prepare("SELECT id FROM sellers WHERE store_slug = ?1")
    .bind(slug)
    .first();

  return context.json({ available: !existing, slug });
});

/* ------------------------------------------------------------------ */
/* Seller: Product templates (public catalog for design tool)          */
/* ------------------------------------------------------------------ */
authRoutesRouter.get("/seller/templates", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const templates = (await database
    .prepare(`SELECT id, name, description, base_price_zar FROM product_templates ORDER BY name ASC`)
    .all()).results || [];

  const views = (await database
    .prepare(`SELECT id, template_id, view_name, mockup_url, safezone_json FROM product_views ORDER BY created_at ASC`)
    .all()).results || [];

  const colors = (await database
    .prepare(`SELECT id, template_id, color_name, hex_code FROM fabric_palettes ORDER BY created_at ASC`)
    .all()).results || [];

  const sizes = (await database
    .prepare(`SELECT id, template_id, size_code, display_name, sort_order FROM template_sizes ORDER BY sort_order ASC`)
    .all()).results || [];

  const result = (templates as Record<string, unknown>[]).map((t) => ({
    id: String(t.id),
    name: String(t.name),
    description: t.description ? String(t.description) : null,
    basePriceZar: t.base_price_zar ? Number(t.base_price_zar) : null,
    views: (views as Record<string, unknown>[])
      .filter((v) => v.template_id === t.id)
      .map((v) => ({
        id: String(v.id),
        viewName: String(v.view_name),
        mockupUrl: String(v.mockup_url),
        safezoneJson: v.safezone_json ? String(v.safezone_json) : null,
      })),
    colors: (colors as Record<string, unknown>[])
      .filter((c) => c.template_id === t.id)
      .map((c) => ({
        id: String(c.id),
        colorName: String(c.color_name),
        hexCode: String(c.hex_code),
      })),
    sizes: (sizes as Record<string, unknown>[])
      .filter((s) => s.template_id === t.id)
      .map((s) => ({
        id: String(s.id),
        sizeCode: String(s.size_code),
        displayName: String(s.display_name),
      })),
  }));

  return context.json({ templates: result });
});

authRoutesRouter.get("/products", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const result = await database
    .prepare(
      `
      SELECT id, seller_id, name, base_price, markup, design_text, design_image_url, design_image_url_back, design_json, design_json_back, mockup_image_url_front, mockup_image_url_back, tshirt_color, sellable_colors, preview_color, status, created_at, updated_at
      FROM products
      WHERE seller_id = ?1
      ORDER BY updated_at DESC
      `
    )
    .bind(user.id)
    .all();

  const rows = (result.results || []).map((row) => mapProduct(row as Record<string, unknown>));
  return context.json({ products: rows });
});

authRoutesRouter.post("/products", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    name: string;
    description?: string;
    basePrice: number;
    markup: number;
    designText?: string;
    designImageUrl?: string | null;
    designImageUrlBack?: string | null;
    designJson?: string | null;
    designJsonBack?: string | null;
    mockupImageUrlFront?: string | null;
    mockupImageUrlBack?: string | null;
    tshirtColor?: string;
    sellableColors?: string;
    previewColor?: string;
    availableSizes?: string;
    templateId?: string | null;
    status?: "draft" | "published";
  };

  // Input validation
  if (!payload.name || typeof payload.name !== "string" || payload.name.trim().length === 0 || payload.name.length > 200) {
    return context.json({ error: "Product name must be 1-200 characters." }, 400);
  }
  if (typeof payload.basePrice !== "number" || !isFinite(payload.basePrice) || payload.basePrice < 0) {
    return context.json({ error: "Base price must be a non-negative number." }, 400);
  }
  if (typeof payload.markup !== "number" || !isFinite(payload.markup) || payload.markup < 0) {
    return context.json({ error: "Markup must be a non-negative number." }, 400);
  }
  if (payload.status && payload.status !== "draft" && payload.status !== "published") {
    return context.json({ error: "Status must be 'draft' or 'published'." }, 400);
  }

  const id = crypto.randomUUID();

  // P8: Batch upsert writes + reads into fewer round-trips
  await database.batch([
    database
      .prepare(`INSERT OR IGNORE INTO sellers (id, email, role) VALUES (?1, ?2, 'seller')`)
      .bind(user.id, `${user.id}@zomieks.local`),
    database
      .prepare(`INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit) VALUES (?1, 'free', 'active', 'monthly', 0, 5)`)
      .bind(user.id),
  ]);

  const [subscription, productCount] = await database.batch([
    database.prepare(`SELECT listing_limit FROM seller_subscriptions WHERE seller_id = ?1`).bind(user.id),
    database.prepare(`SELECT COUNT(*) as count FROM products WHERE seller_id = ?1`).bind(user.id),
  ]);

  const listingLimit = Number((subscription.results[0] as Record<string, unknown>)?.listing_limit || 1);
  if (Number((productCount.results[0] as Record<string, unknown>)?.count || 0) >= listingLimit) {
    return context.json({ error: `Listing limit reached (${listingLimit}). Upgrade plan to add more.` }, 400);
  }

  await database
    .prepare(
      `INSERT INTO products (id, seller_id, name, description, base_price, markup, design_text, design_image_url, design_image_url_back, design_json, design_json_back, mockup_image_url_front, mockup_image_url_back, tshirt_color, sellable_colors, preview_color, available_sizes, template_id, status)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)`
    )
    .bind(
      id, user.id, payload.name, payload.description || "",
      payload.basePrice, payload.markup,
      payload.designText || "", payload.designImageUrl || null,
      payload.designImageUrlBack || null,
      payload.designJson || null, payload.designJsonBack || null,
      payload.mockupImageUrlFront || null, payload.mockupImageUrlBack || null,
      payload.tshirtColor || "#1A1A1A", payload.sellableColors || '["#FFFFFF","#1A1A1A"]',
      payload.previewColor || "#1A1A1A",
      payload.availableSizes || '["S","M","L","XL","2XL","3XL"]',
      payload.templateId || null,
      payload.status || "draft"
    )
    .run();

  return context.json({ id }, 201);
});

authRoutesRouter.patch("/products/:id", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const id = context.req.param("id");
  const payload = (await context.req.json()) as {
    name: string;
    description?: string;
    basePrice: number;
    markup: number;
    designText?: string;
    designImageUrl?: string | null;
    designImageUrlBack?: string | null;
    designJson?: string | null;
    designJsonBack?: string | null;
    mockupImageUrlFront?: string | null;
    mockupImageUrlBack?: string | null;
    tshirtColor?: string;
    sellableColors?: string;
    previewColor?: string;
    availableSizes?: string;
    templateId?: string | null;
    status?: "draft" | "published";
  };

  // Input validation
  if (!payload.name || typeof payload.name !== "string" || payload.name.trim().length === 0 || payload.name.length > 200) {
    return context.json({ error: "Product name must be 1-200 characters." }, 400);
  }
  if (typeof payload.basePrice !== "number" || !isFinite(payload.basePrice) || payload.basePrice < 0) {
    return context.json({ error: "Base price must be a non-negative number." }, 400);
  }
  if (typeof payload.markup !== "number" || !isFinite(payload.markup) || payload.markup < 0) {
    return context.json({ error: "Markup must be a non-negative number." }, 400);
  }
  if (payload.status && payload.status !== "draft" && payload.status !== "published") {
    return context.json({ error: "Status must be 'draft' or 'published'." }, 400);
  }

  // Save previous design_json for version history (Feature 14)
  if (payload.designJson) {
    await database
      .prepare(`UPDATE products SET design_json_previous = design_json WHERE id = ?1 AND seller_id = ?2`)
      .bind(id, user.id)
      .run();
  }

  const result = await database
    .prepare(
      `
      UPDATE products
      SET name = ?1,
          description = ?2,
          base_price = ?3,
          markup = ?4,
          design_text = ?5,
          design_image_url = ?6,
          design_image_url_back = ?7,
          design_json = ?8,
          design_json_back = ?9,
          mockup_image_url_front = ?10,
          mockup_image_url_back = ?11,
          tshirt_color = ?12,
          sellable_colors = ?13,
          preview_color = ?14,
          available_sizes = ?15,
          template_id = ?16,
          status = ?17,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?18 AND seller_id = ?19
      `
    )
    .bind(
      payload.name,
      payload.description || "",
      payload.basePrice,
      payload.markup,
      payload.designText || "",
      payload.designImageUrl || null,
      payload.designImageUrlBack || null,
      payload.designJson || null,
      payload.designJsonBack || null,
      payload.mockupImageUrlFront || null,
      payload.mockupImageUrlBack || null,
      payload.tshirtColor || "#1A1A1A",
      payload.sellableColors || '["#FFFFFF","#1A1A1A"]',
      payload.previewColor || "#1A1A1A",
      payload.availableSizes || '["S","M","L","XL","2XL","3XL"]',
      payload.templateId || null,
      payload.status || "draft",
      id,
      user.id
    )
    .run();

  if (!result.success) {
    return context.json({ error: "Unable to update product." }, 400);
  }

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Seller profile endpoints                                            */
/* ------------------------------------------------------------------ */
authRoutesRouter.get("/seller/profile", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const seller = await database
    .prepare("SELECT name, email, store_slug, kyc_status, created_at FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first();

  if (!seller) return context.json({ error: "Seller not found" }, 404);
  return context.json({ profile: seller });
});

authRoutesRouter.put("/seller/profile", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const body = await context.req.json<{ name?: string }>();
  if (body.name) {
    const sanitized = sanitizeText(body.name).slice(0, 100);
    await database.prepare("UPDATE sellers SET name = ?1 WHERE id = ?2").bind(sanitized, user.id).run();
  }
  return context.json({ ok: true });
});

authRoutesRouter.put("/seller/change-password", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`change-pw:${ip}`, 5))) {
    return context.json({ error: "Too many attempts. Try again later." }, 429);
  }

  const body = await context.req.json<{ currentPassword: string; newPassword: string }>();
  if (!body.currentPassword || !body.newPassword) {
    return context.json({ error: "Both current and new passwords required." }, 400);
  }
  if (body.newPassword.length < 8) {
    return context.json({ error: "New password must be at least 8 characters." }, 400);
  }

  const seller = await database.prepare("SELECT password_hash FROM sellers WHERE id = ?1").bind(user.id).first<Record<string, unknown>>();
  if (!seller?.password_hash) return context.json({ error: "Account not found." }, 404);

  const valid = await verifyPassword(body.currentPassword, String(seller.password_hash));
  if (!valid) return context.json({ error: "Current password is incorrect." }, 403);

  const newHash = await hashPassword(body.newPassword);
  await database.prepare("UPDATE sellers SET password_hash = ?1 WHERE id = ?2").bind(newHash, user.id).run();
  return context.json({ ok: true });
});

authRoutesRouter.delete("/products/:id", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const id = context.req.param("id");

  const result = await database
    .prepare(
      `
      DELETE FROM products
      WHERE id = ?1 AND seller_id = ?2
      `
    )
    .bind(id, user.id)
    .run();

  if (!result.meta.changes) {
    return context.json({ error: "Product not found or not owned by you." }, 404);
  }

  return context.json({ ok: true });
});

// Seller transaction history (from ledger)
authRoutesRouter.get("/seller/transactions", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const limit = Math.min(Number(context.req.query("limit") || 50), 100);
  const cursor = context.req.query("cursor");
  const typeFilter = context.req.query("type");

  let query = `SELECT id, type, amount, balance_after, reference_type, reference_id, description, created_at
               FROM ledger_entries WHERE seller_id = ?1`;
  const binds: unknown[] = [user.id];
  let bindIdx = 2;

  if (typeFilter) {
    query += ` AND type = ?${bindIdx}`;
    binds.push(typeFilter);
    bindIdx++;
  }

  if (cursor) {
    query += ` AND created_at < ?${bindIdx}`;
    binds.push(cursor);
    bindIdx++;
  }
  query += ` ORDER BY created_at DESC LIMIT ?${bindIdx}`;
  binds.push(limit + 1);

  const result = await database.prepare(query).bind(...binds).all();
  const rows = result.results || [];
  const hasMore = rows.length > limit;
  const transactions = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? String((transactions[transactions.length - 1] as Record<string, unknown>).created_at) : null;

  return context.json({ transactions, nextCursor });
});

// Seller financial summary
authRoutesRouter.get("/seller/financial-summary", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const result = await database.prepare(
    `SELECT strftime('%Y-%m', created_at) AS month,
            COUNT(*) AS order_count,
            SUM(subtotal) AS total_revenue,
            SUM(platform_fee) AS total_fees,
            SUM(seller_amount) AS total_earnings
     FROM orders
     WHERE seller_id = ?1 AND status IN ('paid', 'completed', 'shipped', 'delivered')
     GROUP BY strftime('%Y-%m', created_at)
     ORDER BY month DESC
     LIMIT 12`
  ).bind(user.id).all();

  return context.json({ summary: result.results || [] });
});

// CSV export (from ledger)
authRoutesRouter.get("/seller/transactions/export", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const result = await database.prepare(
    `SELECT type, description, amount, balance_after, reference_type, reference_id, created_at
     FROM ledger_entries WHERE seller_id = ?1
     ORDER BY created_at DESC`
  ).bind(user.id).all();

  const rows = result.results || [];
  let csv = "Date,Type,Description,Amount,Balance After,Reference Type,Reference ID\n";
  for (const r of rows as Record<string, unknown>[]) {
    const desc = String(r.description || "").replace(/,/g, ";");
    csv += `${r.created_at},${r.type},"${desc}",${r.amount},${r.balance_after || ""},${r.reference_type || ""},${r.reference_id || ""}\n`;
  }

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="zomieks-ledger-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
});

// Admin: platform-wide ledger view
authRoutesRouter.get("/admin/ledger", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const limit = Math.min(Number(context.req.query("limit") || 50), 100);
  const cursor = context.req.query("cursor");
  const sellerId = context.req.query("seller_id");
  const typeFilter = context.req.query("type");

  let query = `SELECT l.id, l.seller_id, s.name AS seller_name, l.type, l.amount, l.balance_after,
                      l.reference_type, l.reference_id, l.description, l.created_at
               FROM ledger_entries l
               LEFT JOIN sellers s ON s.id = l.seller_id
               WHERE 1=1`;
  const binds: unknown[] = [];
  let bindIdx = 1;

  if (sellerId) {
    query += ` AND l.seller_id = ?${bindIdx}`;
    binds.push(sellerId);
    bindIdx++;
  }
  if (typeFilter) {
    query += ` AND l.type = ?${bindIdx}`;
    binds.push(typeFilter);
    bindIdx++;
  }
  if (cursor) {
    query += ` AND l.created_at < ?${bindIdx}`;
    binds.push(cursor);
    bindIdx++;
  }

  query += ` ORDER BY l.created_at DESC LIMIT ?${bindIdx}`;
  binds.push(limit + 1);

  const result = await database.prepare(query).bind(...binds).all();
  const rows = result.results || [];
  const hasMore = rows.length > limit;
  const entries = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? String((entries[entries.length - 1] as Record<string, unknown>).created_at) : null;

  return context.json({ entries, nextCursor });
});
