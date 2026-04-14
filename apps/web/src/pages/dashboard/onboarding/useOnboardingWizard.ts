import { useState, useEffect, useCallback } from "react";
import { API_BASE, authFetch } from "../../../lib/api";

export type OnboardingState = {
  currentStep: number;
  completedAt: string | null;
  loading: boolean;
  /** Draft form data persisted in localStorage */
  draft: {
    storeName?: string;
    /** Custom store subdomain (maps to /store/<slug>). */
    storeUrl?: string;
    /** Legacy field — kept for backwards-compat with drafts saved before
     *  the Store-URL input replaced it. New drafts won't write this. */
    tagline?: string;
    /** Step 2 now captures the seller's brand "vibe" (Streetwear, Faith,
     *  Gym, Minimal, Motivation, Funny) instead of a storefront theme.
     *  This preset seeds the default text + template in step 3. */
    stylePreset?: string;
    markup?: number;
    /** Quick-design picks so navigating back to step 3 restores selections. */
    quickDesign?: {
      productId?: string;
      colorHex?: string;
      templateId?: string;
      line1?: string;
      line2?: string;
      /** Optional image data-url uploaded in step 3 (not yet persisted
       *  to R2 — step 3 uploads when the user continues). */
      imageDataUrl?: string;
    };
  };
};

const DRAFT_KEY = "zomieks_onboarding_draft";

function loadDraft(): OnboardingState["draft"] {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed._ts && Date.now() - parsed._ts > 30 * 24 * 60 * 60 * 1000) {
      localStorage.removeItem(DRAFT_KEY);
      return {};
    }
    return parsed;
  } catch { return {}; }
}

function saveDraft(draft: OnboardingState["draft"]) {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, _ts: Date.now() })); } catch { /* ignore */ }
}

export function useOnboardingWizard() {
  const [state, setState] = useState<OnboardingState>({
    currentStep: 1,
    completedAt: null,
    loading: true,
    draft: loadDraft(),
  });

  // Load onboarding state from server
  useEffect(() => {
    authFetch(`${API_BASE}/seller/onboarding`)
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json() as { step: number; completedAt: string | null };
          setState((prev) => ({
            ...prev,
            currentStep: Math.min((data.step || 0) + 1, 5),
            completedAt: data.completedAt,
            loading: false,
          }));
        } else {
          // API might not have the endpoint yet — just start fresh
          setState((prev) => ({ ...prev, loading: false }));
        }
      })
      .catch(() => setState((prev) => ({ ...prev, loading: false })));
  }, []);

  const goToStep = useCallback((step: number) => {
    setState((prev) => ({ ...prev, currentStep: Math.max(1, Math.min(5, step)) }));
  }, []);

  /**
   * Mark a step complete and advance the UI.
   *
   * For the FINAL step (5) the caller can pass `{ requirePublished: true }`
   * to refuse completion when the seller hasn't yet published a product.
   * Returns true on success and false when the gate blocks completion so
   * the caller can show a clear error.
   */
  const completeStep = useCallback(
    async (
      step: number,
      opts?: { requirePublished?: boolean; hasPublishedProduct?: boolean },
    ): Promise<boolean> => {
      const isLast = step >= 5;
      // Completion gate: if the caller asks for it AND there's no published
      // product, refuse to flip onboarding_completed_at — but still let the
      // user re-enter the step to publish.
      if (isLast && opts?.requirePublished && !opts.hasPublishedProduct) {
        return false;
      }

      // Advance UI immediately — don't block on API
      const nextStep = step < 5 ? step + 1 : 5;
      setState((prev) => ({
        ...prev,
        currentStep: nextStep,
        completedAt: isLast ? new Date().toISOString() : prev.completedAt,
      }));

      // Save progress to server in background (non-blocking)
      try {
        await authFetch(`${API_BASE}/seller/onboarding`, {
          method: "PUT",
          body: JSON.stringify({ step }),
        });
      } catch { /* server save failed — UI still advances */ }
      return true;
    },
    [],
  );

  const skipStep = useCallback(() => {
    setState((prev) => {
      const next = prev.currentStep + 1;
      if (next > 5) {
        // Skipped past last step — complete the wizard
        return { ...prev, completedAt: new Date().toISOString() };
      }
      return { ...prev, currentStep: next };
    });
  }, []);

  const dismissWizard = useCallback(async () => {
    // Set completed immediately so UI can navigate
    setState((prev) => ({ ...prev, completedAt: new Date().toISOString() }));
    localStorage.removeItem(DRAFT_KEY);
    // Tell server in background
    try {
      await authFetch(`${API_BASE}/seller/onboarding/dismiss`, { method: "POST" });
    } catch { /* ignore */ }
  }, []);

  const updateDraft = useCallback((partial: Partial<OnboardingState["draft"]>) => {
    setState((prev) => {
      const next = { ...prev.draft, ...partial };
      saveDraft(next);
      return { ...prev, draft: next };
    });
  }, []);

  return {
    ...state,
    goToStep,
    completeStep,
    skipStep,
    dismissWizard,
    updateDraft,
  };
}
