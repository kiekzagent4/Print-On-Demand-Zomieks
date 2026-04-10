import { getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { createRouter } from "./types";

export const sessionRouter = createRouter();

sessionRouter.get("/auth/session", async (context) => {
  const user = getUserContext(context);

  // Validate the seller still exists in DB (catches stale sessions after DB reset)
  let isEmailVerified = false;
  let isSandbox = false;
  let onboardingStep = 0;
  let onboardingCompletedAt: string | null = null;
  if (user.role === "seller" && user.id !== "guest-user") {
    const database = requireDatabase(context);
    if (database) {
      const sellerRow = await database
        .prepare("SELECT id, is_email_verified, is_sandbox, onboarding_step, onboarding_completed_at FROM sellers WHERE id = ?1")
        .bind(user.id)
        .first<Record<string, unknown>>();
      if (!sellerRow) {
        return context.json({ error: "Account no longer exists. Please log out and register again.", valid: false }, 404);
      }
      isEmailVerified = !!sellerRow.is_email_verified;
      isSandbox = !!sellerRow.is_sandbox;
      onboardingStep = Number(sellerRow.onboarding_step) || 0;
      onboardingCompletedAt = sellerRow.onboarding_completed_at ? String(sellerRow.onboarding_completed_at) : null;
    }
  }

  return context.json({
    user: { ...user, isEmailVerified, isSandbox, onboardingStep, onboardingCompletedAt },
    valid: true,
    saOnly: true
  });
});

/** Cookie-based session hydration — returns user info if cookie auth is valid */
sessionRouter.get("/auth/me", async (context) => {
  const user = getUserContext(context);
  if (!user?.id || user.id === "guest-user") {
    return context.json({ user: null }, 200);
  }

  let isEmailVerified = false;
  let isSandboxMe = false;
  let onboardingStepMe = 0;
  let onboardingCompletedAtMe: string | null = null;
  if (user.role === "seller") {
    const database = requireDatabase(context);
    if (database) {
      const sellerRow = await database
        .prepare("SELECT id, is_email_verified, is_sandbox, onboarding_step, onboarding_completed_at FROM sellers WHERE id = ?1")
        .bind(user.id)
        .first<Record<string, unknown>>();
      if (!sellerRow) {
        return context.json({ user: null }, 200);
      }
      isEmailVerified = !!sellerRow.is_email_verified;
      isSandboxMe = !!sellerRow.is_sandbox;
      onboardingStepMe = Number(sellerRow.onboarding_step) || 0;
      onboardingCompletedAtMe = sellerRow.onboarding_completed_at ? String(sellerRow.onboarding_completed_at) : null;
    }
  }

  return context.json({
    user: { ...user, isEmailVerified, isSandbox: isSandboxMe, onboardingStep: onboardingStepMe, onboardingCompletedAt: onboardingCompletedAtMe },
  });
});

sessionRouter.get("/auth/check-slug/:slug", async (context) => {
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
