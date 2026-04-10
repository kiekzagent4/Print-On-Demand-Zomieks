import { useState, useEffect, useCallback } from "react";
import { API_BASE, authFetch } from "../../../lib/api";

export type OnboardingState = {
  currentStep: number;
  completedAt: string | null;
  loading: boolean;
  /** Draft form data persisted in localStorage */
  draft: { storeName?: string; tagline?: string; themeId?: string; markup?: number };
};

const DRAFT_KEY = "zomieks_onboarding_draft";

function loadDraft(): OnboardingState["draft"] {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    // Expire after 30 days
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
            currentStep: Math.min((data.step || 0) + 1, 5), // next uncompleted step
            completedAt: data.completedAt,
            loading: false,
          }));
        } else {
          setState((prev) => ({ ...prev, loading: false }));
        }
      })
      .catch(() => setState((prev) => ({ ...prev, loading: false })));
  }, []);

  const goToStep = useCallback((step: number) => {
    setState((prev) => ({ ...prev, currentStep: Math.max(1, Math.min(5, step)) }));
  }, []);

  const completeStep = useCallback(async (step: number) => {
    try {
      const res = await authFetch(`${API_BASE}/seller/onboarding`, {
        method: "PUT",
        body: JSON.stringify({ step }),
      });
      if (res.ok) {
        const data = await res.json() as { step: number; completedAt: string | null };
        setState((prev) => ({
          ...prev,
          currentStep: step < 5 ? step + 1 : 5,
          completedAt: data.completedAt,
        }));
      }
    } catch { /* ignore */ }
  }, []);

  const skipStep = useCallback(() => {
    setState((prev) => ({
      ...prev,
      currentStep: Math.min(prev.currentStep + 1, 5),
    }));
  }, []);

  const dismissWizard = useCallback(async () => {
    try {
      await authFetch(`${API_BASE}/seller/onboarding/dismiss`, { method: "POST" });
      setState((prev) => ({ ...prev, completedAt: new Date().toISOString() }));
      localStorage.removeItem(DRAFT_KEY);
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
