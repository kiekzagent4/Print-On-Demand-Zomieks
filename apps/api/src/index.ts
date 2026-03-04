import { Hono } from "hono";
import { cors } from "hono/cors";
import { attachUserContext, getUserContext, requireRole } from "./auth";
import { mapProduct, requireDatabase } from "./db";
import { ordersRouter } from "./orders";
import { payoutsRouter } from "./payouts";
import { billingRouter } from "./billing";
import { growthRouter } from "./growth";
import { storefrontRouter } from "./storefront";
import { insightsRouter } from "./insights";
import { adminRouter } from "./admin";
import { assetsRouter } from "./assets";
import { analyticsRouter } from "./analytics";
import {
  hashPassword,
  verifyPassword,
  createJWT,
  createRefreshToken,
  verifyRefreshToken,
  securityHeaders,
  checkRateLimit,
  isValidEmail,
  sanitizeText,
  auditLog,
} from "./security";

type Env = {
  PLATFORM_FEE_PERCENT: string;
  DEFAULT_CURRENCY: string;
  WITHDRAWAL_MIN_ZAR?: string;
  OZOW_CALLBACK_SECRET?: string;
  JWT_SECRET?: string;
  DB?: D1Database;
  ASSETS?: R2Bucket;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// CORS — restrict to known origins (auto-allows dev containers)
app.use("*", cors({
  origin: (origin) => {
    // Production domains
    const allowed = [
      "http://localhost:5173",
      "http://localhost:4173",
      "http://127.0.0.1:5173",
      "http://127.0.0.1:4173",
      "https://zomieks.co.za",
      "https://www.zomieks.co.za",
    ];
    if (allowed.includes(origin)) return origin;

    // GitHub Codespaces — *.app.github.dev / *.github.dev
    if (origin.endsWith(".app.github.dev") || origin.endsWith(".github.dev")) return origin;
    // Gitpod
    if (origin.endsWith(".gitpod.io")) return origin;
    // CodeSandbox
    if (origin.endsWith(".csb.app") || origin.endsWith(".codesandbox.io")) return origin;

    return "";
  },
  allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowHeaders: ["Content-Type", "Authorization"],
  credentials: true,
  maxAge: 86400,
}));

// Security headers on all responses
app.use("*", securityHeaders());

app.use("*", attachUserContext);

// Global error handler — surface actual error details in dev mode
app.onError((err, c) => {
  console.error("[API Error]", err.message, err.stack);
  return c.json({ error: err.message, stack: err.stack }, 500);
});

app.get("/health", (context) => {
  return context.json({
    ok: true,
    service: "zomieks-api",
    region: "south-africa",
    currency: context.env.DEFAULT_CURRENCY
  });
});

app.post("/pricing/calculate", async (context) => {
  const payload = (await context.req.json()) as {
    basePrice: number;
    markup: number;
  };

  const salePrice = payload.basePrice + payload.markup;
  const feePercent = Number(context.env.PLATFORM_FEE_PERCENT || "15");
  const platformFee = salePrice * (feePercent / 100);
  const sellerPayout = salePrice - platformFee;

  return context.json({
    salePrice,
    platformFee,
    sellerPayout,
    currency: context.env.DEFAULT_CURRENCY
  });
});

app.route("/", ordersRouter);
app.route("/", payoutsRouter);
app.route("/", billingRouter);
app.route("/", growthRouter);
app.route("/", storefrontRouter);
app.route("/", insightsRouter);
app.route("/", adminRouter);
app.route("/", assetsRouter);
app.route("/", analyticsRouter);

app.get("/auth/session", async (context) => {
  const user = getUserContext(context);

  // Validate the seller still exists in DB (catches stale sessions after DB reset)
  if (user.role === "seller" && user.id !== "guest-user") {
    const database = requireDatabase(context);
    if (database) {
      const exists = await database
        .prepare("SELECT id FROM sellers WHERE id = ?1")
        .bind(user.id)
        .first();
      if (!exists) {
        return context.json({ error: "Account no longer exists. Please log out and register again.", valid: false }, 404);
      }
    }
  }

  return context.json({
    user,
    valid: true,
    saOnly: true
  });
});

/* ------------------------------------------------------------------ */
/* Auth: Seller register                                               */
/* ------------------------------------------------------------------ */
app.post("/auth/register", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 5 registrations per IP per minute
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!checkRateLimit(`register:${ip}`, 5)) {
    return context.json({ error: "Too many requests. Please try again later." }, 429);
  }

  const body = (await context.req.json()) as {
    name: string;
    email: string;
    password: string;
    storeSlug: string;
  };

  if (!body.name?.trim() || !body.email?.trim() || !body.storeSlug?.trim()) {
    return context.json({ error: "Name, email and store URL are required." }, 400);
  }

  if (!body.password || body.password.length < 8) {
    return context.json({ error: "Password must be at least 8 characters." }, 400);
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

  return context.json({
    user: { id, email, role: "seller", name, storeSlug: slug },
    token,
    refreshToken,
  }, 201);
});

/* ------------------------------------------------------------------ */
/* Auth: Seller login                                                  */
/* ------------------------------------------------------------------ */
app.post("/auth/login", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 10 login attempts per IP per minute
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!checkRateLimit(`login:${ip}`, 10)) {
    return context.json({ error: "Too many login attempts. Please wait a moment." }, 429);
  }

  const body = (await context.req.json()) as { email: string; password: string };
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
/* Auth: Admin login (separate, with passphrase)                       */
/* ------------------------------------------------------------------ */
app.post("/admin/auth/login", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 5 admin login attempts per IP per minute
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!checkRateLimit(`admin-login:${ip}`, 5)) {
    return context.json({ error: "Too many login attempts. Please wait." }, 429);
  }

  const body = (await context.req.json()) as { email: string; passphrase: string };
  if (!body.email?.trim() || !body.passphrase?.trim()) {
    return context.json({ error: "Email and passphrase are required." }, 400);
  }

  // Try hashed passphrase first, fall back to plain text for migration
  const admin = await database
    .prepare("SELECT id, email, name, passphrase, passphrase_hash FROM admin_users WHERE email = ?1")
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
        .prepare("UPDATE admin_users SET passphrase_hash = ?1, passphrase = NULL WHERE id = ?2")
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
    { sub: String(admin.id), role: "admin", email: String(admin.email), name: String(admin.name || "Admin") },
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
app.post("/auth/refresh", async (context) => {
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
      .prepare("SELECT id, email, name FROM admin_users WHERE id = ?1")
      .bind(payload.sub)
      .first<Record<string, unknown>>();
    if (!admin) return context.json({ error: "User not found." }, 401);

    const token = await createJWT(
      { sub: String(admin.id), role: "admin", email: String(admin.email), name: String(admin.name || "Admin") },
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
app.get("/auth/check-slug/:slug", async (context) => {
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

app.get("/products", async (context) => {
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
      SELECT id, seller_id, name, base_price, markup, design_text, design_image_url, tshirt_color, status, created_at, updated_at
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

app.post("/products", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    name: string;
    basePrice: number;
    markup: number;
    designText?: string;
    designImageUrl?: string | null;
    tshirtColor?: string;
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
      .prepare(`INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit) VALUES (?1, 'free', 'active', 'monthly', 0, 1)`)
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
      `INSERT INTO products (id, seller_id, name, base_price, markup, design_text, design_image_url, tshirt_color, status)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`
    )
    .bind(
      id, user.id, payload.name, payload.basePrice, payload.markup,
      payload.designText || "", payload.designImageUrl || null,
      payload.tshirtColor || "White", payload.status || "draft"
    )
    .run();

  return context.json({ id }, 201);
});

app.patch("/products/:id", async (context) => {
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
    basePrice: number;
    markup: number;
    designText?: string;
    designImageUrl?: string | null;
    tshirtColor?: string;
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

  const result = await database
    .prepare(
      `
      UPDATE products
      SET name = ?1,
          base_price = ?2,
          markup = ?3,
          design_text = ?4,
          design_image_url = ?5,
          tshirt_color = ?6,
          status = ?7,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?8 AND seller_id = ?9
      `
    )
    .bind(
      payload.name,
      payload.basePrice,
      payload.markup,
      payload.designText || "",
      payload.designImageUrl || null,
      payload.tshirtColor || "White",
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

app.delete("/products/:id", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const id = context.req.param("id");

  await database
    .prepare(
      `
      DELETE FROM products
      WHERE id = ?1 AND seller_id = ?2
      `
    )
    .bind(id, user.id)
    .run();

  return context.json({ ok: true });
});

export default app;
