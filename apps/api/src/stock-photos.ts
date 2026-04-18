import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { checkRateLimit } from "./security";

type Env = {
  PEXELS_API_KEY?: string;
  CONFIG_CACHE?: KVNamespace;
};

type Variables = {
  user: { id: string; role: "buyer" | "seller" | "admin" };
};

export const stockPhotosRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

stockPhotosRouter.get("/seller/stock-photos/search", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const user = getUserContext(context);
  const apiKey = context.env.PEXELS_API_KEY;
  if (!apiKey) {
    return context.json({ error: "Stock photo service is not configured." }, 503);
  }

  // Rate limit: 10 searches per minute per seller
  if (!(await checkRateLimit(`stock-photos:${user.id}`, 10))) {
    return context.json({ error: "Too many searches. Please wait a moment." }, 429);
  }

  const query = context.req.query("q")?.trim();
  if (!query || query.length < 2 || query.length > 100) {
    return context.json({ error: "Search query must be 2-100 characters." }, 400);
  }

  const page = Math.max(1, Math.min(50, parseInt(context.req.query("page") || "1", 10) || 1));
  const perPage = Math.max(1, Math.min(40, parseInt(context.req.query("per_page") || "20", 10) || 20));

  // Check KV cache first (1 hour TTL)
  const kvCache = context.env.CONFIG_CACHE as KVNamespace | undefined;
  const cacheKey = `stock-photos:${query.toLowerCase()}:${page}:${perPage}`;
  if (kvCache) {
    const cached = await kvCache.get(cacheKey, "json");
    if (cached) return context.json(cached);
  }

  // Proxy to Pexels API
  const url = new URL("https://api.pexels.com/v1/search");
  url.searchParams.set("query", query);
  url.searchParams.set("page", String(page));
  url.searchParams.set("per_page", String(perPage));

  const response = await fetch(url.toString(), {
    headers: { Authorization: apiKey },
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    console.error(`[stock-photos] Pexels API error: ${response.status}`);
    return context.json({ error: "Stock photo search failed. Please try again." }, 502);
  }

  const data = (await response.json()) as {
    photos: Array<{
      id: number;
      alt: string;
      photographer: string;
      src: { small: string; medium: string; large: string; original: string };
      width: number;
      height: number;
    }>;
    total_results: number;
    next_page?: string;
  };

  const result = {
    photos: data.photos.map((p) => ({
      id: p.id,
      alt: p.alt || "",
      photographer: p.photographer,
      src: { small: p.src.small, medium: p.src.medium, large: p.src.large },
      width: p.width,
      height: p.height,
    })),
    totalResults: data.total_results,
    hasMore: !!data.next_page,
    page,
  };

  // Cache for 1 hour
  if (kvCache) {
    await kvCache.put(cacheKey, JSON.stringify(result), { expirationTtl: 3600 }).catch(() => {});
  }

  return context.json(result);
});
