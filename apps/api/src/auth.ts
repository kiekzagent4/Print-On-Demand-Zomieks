import type { Context, Next } from "hono";
import { verifyJWT, type JWTPayload } from "./security";
import { getAccessTokenFromCookie } from "./cookies";

export type UserRole = "buyer" | "seller" | "admin";

export type UserContext = {
  id: string;
  role: UserRole;
  email?: string;
  name?: string;
  storeSlug?: string;
};

const roles: UserRole[] = ["buyer", "seller", "admin"];

/**
 * Middleware: reads JWT Bearer token and sets user context.
 * Falls back to guest buyer when no valid token is present.
 *
 * SECURITY: Legacy header-based auth (x-admin-token, x-user-role) has been
 * removed. All authenticated requests MUST use a signed JWT.
 */
export async function attachUserContext(context: Context, next: Next) {
  const jwtSecret = (context.env as Record<string, string>).JWT_SECRET;
  if (!jwtSecret) {
    return context.json({ error: "Server misconfiguration: JWT_SECRET is not set." }, 500);
  }

  // Check for JWT: Authorization header first, then HttpOnly cookie fallback
  const authHeader = context.req.header("authorization");
  const rawToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7)
    : getAccessTokenFromCookie(context);

  if (rawToken) {
    const payload: JWTPayload | null = await verifyJWT(rawToken, jwtSecret);
    if (payload && roles.includes(payload.role as UserRole)) {
      context.set("user", {
        id: payload.sub,
        role: payload.role as UserRole,
        email: payload.email,
        name: payload.name,
        storeSlug: payload.storeSlug,
      } satisfies UserContext);
      await next();
      return;
    }
  }

  // No valid JWT — default to unauthenticated guest
  context.set("user", {
    id: "guest-user",
    role: "buyer" as UserRole,
  } satisfies UserContext);

  await next();
}

export function getUserContext(context: Context): UserContext {
  return (context.get("user") as UserContext) || { id: "guest-user", role: "buyer" };
}

export function requireRole(context: Context, allowedRoles: UserRole[]) {
  const user = getUserContext(context);
  if (!allowedRoles.includes(user.role)) {
    return context.json({
      error: "Forbidden for current role.",
      currentRole: user.role,
      requiredRoles: allowedRoles,
    }, 403);
  }
  return null;
}
