import { useEffect, useState, useCallback, useRef } from "react";
import { API_BASE, authFetch } from "../../../lib/api";
import type { ThemeData, SectionSettings, PaidThemeConfig, HistoryEntry } from "./types";
import { TEMPLATES, DEFAULT_SECTIONS, FIXED_NAV_LINKS, MAX_HISTORY } from "./constants";

/* ------------------------------------------------------------------ */
/*  Debounced callback hook                                            */
/* ------------------------------------------------------------------ */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useDebouncedCallback<T extends (...args: any[]) => void>(fn: T, delay: number): T {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
  return useCallback((...args: Parameters<T>) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => fnRef.current(...args), delay);
  }, [delay]) as unknown as T;
}

/* ------------------------------------------------------------------ */
/*  Undo / Redo hook                                                   */
/* ------------------------------------------------------------------ */
export function useUndoRedo(
  theme: ThemeData,
  sections: SectionSettings,
  setTheme: React.Dispatch<React.SetStateAction<ThemeData>>,
  setSections: React.Dispatch<React.SetStateAction<SectionSettings>>,
  loading: boolean,
) {
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const isUndoRedoRef = useRef(false);

  useEffect(() => {
    if (isUndoRedoRef.current) {
      isUndoRedoRef.current = false;
      return;
    }
    if (loading) return;
    const entry: HistoryEntry = { theme: { ...theme }, sections: JSON.parse(JSON.stringify(sections)) };
    setHistory((prev) => {
      const trimmed = prev.slice(0, historyIndex + 1);
      const next = [...trimmed, entry];
      if (next.length > MAX_HISTORY) next.shift();
      return next;
    });
    setHistoryIndex((prev) => Math.min(prev + 1, MAX_HISTORY - 1));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, sections]);

  const undo = useCallback(() => {
    if (historyIndex <= 0) return;
    isUndoRedoRef.current = true;
    const prev = history[historyIndex - 1];
    setTheme(prev.theme);
    setSections(prev.sections);
    setHistoryIndex((i) => i - 1);
  }, [history, historyIndex, setTheme, setSections]);

  const redo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    isUndoRedoRef.current = true;
    const next = history[historyIndex + 1];
    setTheme(next.theme);
    setSections(next.sections);
    setHistoryIndex((i) => i + 1);
  }, [history, historyIndex, setTheme, setSections]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      if ((e.ctrlKey || e.metaKey) && (e.key === "y" || (e.key === "z" && e.shiftKey))) { e.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [undo, redo]);

  return { historyIndex, historyLength: history.length, undo, redo };
}

/* ------------------------------------------------------------------ */
/*  File upload helpers                                                 */
/* ------------------------------------------------------------------ */
export function useFileUpload() {
  const fileToDataUrl = useCallback(
    (file: File): Promise<string> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      }),
    [],
  );

  const uploadFile = useCallback(
    async (file: File): Promise<string | null> => {
      try {
        const fd = new FormData();
        fd.append("file", file);
        const res = await authFetch(`${API_BASE}/seller/assets`, {
          method: "POST",
          body: fd,
        });
        if (res.ok) {
          const data = await res.json() as { assetUrl: string };
          return `${API_BASE}${data.assetUrl}`;
        }
      } catch (err) { console.warn("File upload failed, falling back to data URL", err); }
      return fileToDataUrl(file);
    },
    [fileToDataUrl],
  );

  return { uploadFile };
}

/* ------------------------------------------------------------------ */
/*  Load initial data                                                   */
/* ------------------------------------------------------------------ */
export function useLoadWebsiteData(
  setTheme: React.Dispatch<React.SetStateAction<ThemeData>>,
  setSections: React.Dispatch<React.SetStateAction<SectionSettings>>,
  setPurchasedThemes: React.Dispatch<React.SetStateAction<Set<string>>>,
  setPaidThemeConfig: React.Dispatch<React.SetStateAction<PaidThemeConfig>>,
) {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [themeRes, sectionsRes, themesRes, configRes] = await Promise.all([
          authFetch(`${API_BASE}/seller/theme`),
          authFetch(`${API_BASE}/seller/storefront`),
          authFetch(`${API_BASE}/seller/themes`),
          authFetch(`${API_BASE}/seller/theme-config`),
        ]);
        if (themeRes.ok) {
          const data = await themeRes.json() as ThemeData;
          setTheme(data);
        }
        if (sectionsRes.ok) {
          const data = await sectionsRes.json() as Partial<SectionSettings> | null;
          // Defensively merge with defaults to prevent crashes on missing sub-objects
          if (data && typeof data === "object") {
            setSections({
              ...DEFAULT_SECTIONS,
              menu: { ...DEFAULT_SECTIONS.menu, ...(data.menu || {}), links: FIXED_NAV_LINKS },
              banner: { ...DEFAULT_SECTIONS.banner, ...(data.banner || {}) },
              products: { ...DEFAULT_SECTIONS.products, ...(data.products || {}) },
              footer: { ...DEFAULT_SECTIONS.footer, ...(data.footer || {}) },
              announcement: data.announcement ?? DEFAULT_SECTIONS.announcement,
            });
          }
        }
        if (themesRes.ok) {
          const data = await themesRes.json() as { themes: Array<{ id: string; isFree: boolean; purchased: boolean }> };
          const purchased = new Set<string>();
          for (const t of data.themes) {
            if (t.isFree || t.purchased) purchased.add(t.id);
          }
          setPurchasedThemes(purchased);
        }
        if (configRes.ok) {
          const data = await configRes.json() as { config: PaidThemeConfig };
          setPaidThemeConfig(data.config || {});
        }
      } catch (err) {
        console.warn("Website builder: failed to load data, using defaults", err);
      }
      setLoading(false);
    }
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { loading };
}

/* ------------------------------------------------------------------ */
/*  Save + auto-save                                                    */
/* ------------------------------------------------------------------ */
export function useSave(
  theme: ThemeData,
  sections: SectionSettings,
  paidThemeConfig: PaidThemeConfig,
  previewingPaidTheme: string | null,
  loading: boolean,
) {
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [autoSaveStatus, setAutoSaveStatus] = useState<"" | "saving" | "saved" | "error">("");
  const lastSavedRef = useRef<string>("");
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevStateHashRef = useRef<string>("");

  const save = useCallback(async () => {
    if (previewingPaidTheme) {
      setSaveMessage("Subscribe & upgrade to save this theme");
      setTimeout(() => setSaveMessage(""), 3000);
      return false;
    }
    setSaving(true);
    setSaveMessage("");

    const doSave = async () => {
      const activeTmpl = TEMPLATES.find((t) => t.id === theme.templateId);
      const saveRequests: Promise<Response>[] = [
        authFetch(`${API_BASE}/seller/theme`, {
          method: "PUT",
          body: JSON.stringify(theme),
        }),
        authFetch(`${API_BASE}/seller/storefront`, {
          method: "PUT",
          body: JSON.stringify(sections),
        }),
      ];
      if (activeTmpl && !activeTmpl.isFree) {
        saveRequests.push(
          authFetch(`${API_BASE}/seller/theme-config`, {
            method: "PUT",
            body: JSON.stringify(paidThemeConfig),
          })
        );
      }
      return Promise.all(saveRequests);
    };

    try {
      const [themeRes, sectionsRes] = await doSave();

      if (!themeRes.ok || !sectionsRes.ok) {
        const errors: string[] = [];
        for (const res of [themeRes, sectionsRes]) {
          if (!res.ok) {
            try {
              const data = await res.json() as { error?: string };
              errors.push(data.error || `HTTP ${res.status}`);
            } catch {
              errors.push(`HTTP ${res.status}`);
            }
          }
        }
        const msg = errors.join("; ");
        if (themeRes.status === 401 || sectionsRes.status === 401 || themeRes.status === 404 || sectionsRes.status === 404) {
          setSaveMessage(`Session expired — please log out and log in again. (${msg})`);
        } else {
          setSaveMessage(`Failed to save: ${msg}`);
        }
        return false;
      } else {
        setSaveMessage("Saved!");
        lastSavedRef.current = JSON.stringify({ theme, sections });
        setTimeout(() => setSaveMessage(""), 2000);
        return true;
      }
    } catch {
      setSaveMessage("Failed to save — check your connection");
      return false;
    } finally {
      setSaving(false);
    }
  }, [theme, sections, paidThemeConfig, previewingPaidTheme]);

  // Keep a ref to the latest `save` so the auto-save effect can call it
  // without taking save as a dep (which would restart the timer on every
  // paidThemeConfig change and never actually fire).
  const saveRef = useRef(save);
  useEffect(() => { saveRef.current = save; }, [save]);

  // Auto-save: pure timing concern — only the state snapshot triggers it.
  useEffect(() => {
    if (loading || previewingPaidTheme) return;
    const currentState = JSON.stringify({ theme, sections });
    if (currentState === lastSavedRef.current || currentState === prevStateHashRef.current) return;
    prevStateHashRef.current = currentState;

    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(async () => {
      const latestState = JSON.stringify({ theme, sections });
      if (latestState === lastSavedRef.current) return;
      setAutoSaveStatus("saving");
      // Always read the latest save (captures current paidThemeConfig).
      const ok = await saveRef.current();
      setAutoSaveStatus(ok ? "saved" : "error");
      setTimeout(() => setAutoSaveStatus(""), 3000);
    }, 30000);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [theme, sections, loading, previewingPaidTheme]);

  return { saving, saveMessage, setSaveMessage, autoSaveStatus, save };
}

/* ------------------------------------------------------------------ */
/*  Theme marketplace (purchase, preview)                               */
/* ------------------------------------------------------------------ */
export function useThemeMarketplace(
  theme: ThemeData,
  sections: SectionSettings,
  setTheme: React.Dispatch<React.SetStateAction<ThemeData>>,
  setSections: React.Dispatch<React.SetStateAction<SectionSettings>>,
  purchasedThemes: Set<string>,
  setPurchasedThemes: React.Dispatch<React.SetStateAction<Set<string>>>,
  planCode: string,
  setSaveMessage: (msg: string) => void,
) {
  const [previewingPaidTheme, setPreviewingPaidTheme] = useState<string | null>(null);
  const [savedThemeBeforePreview, setSavedThemeBeforePreview] = useState<{ theme: ThemeData; sections: SectionSettings } | null>(null);
  const [showPurchaseModal, setShowPurchaseModal] = useState<string | null>(null);
  const [purchasing, setPurchasing] = useState(false);

  const handlePurchaseTheme = useCallback(async (themeId: string) => {
    if (planCode !== "pro") {
      setShowPurchaseModal(null);
      setSaveMessage("Active Pro subscription required for premium themes. Upgrade in Settings → Billing.");
      setTimeout(() => setSaveMessage(""), 5000);
      return;
    }
    setPurchasing(true);
    try {
      const res = await authFetch(`${API_BASE}/seller/themes/${themeId}/purchase`, {
        method: "POST",
      });
      if (res.ok) {
        setPurchasedThemes((prev) => new Set([...prev, themeId]));
        setShowPurchaseModal(null);
        setPreviewingPaidTheme(null);
        setSavedThemeBeforePreview(null);
        const tmpl = TEMPLATES.find((t) => t.id === themeId);
        if (tmpl && theme.templateId !== tmpl.id) {
          setTheme((prev) => ({
            ...prev,
            templateId: tmpl.id,
            primaryColor: tmpl.defaults.primary,
            secondaryColor: tmpl.defaults.secondary,
            fontFamily: tmpl.defaults.font,
            menuStyle: tmpl.defaults.menuStyle,
            footerStyle: tmpl.defaults.footerStyle,
            cardStyle: tmpl.defaults.cardStyle,
            cardShadow: tmpl.defaults.cardShadow,
          }));
          setSections((prev) => ({
            ...prev,
            footer: { ...prev.footer, layoutBgColor: tmpl.defaults.layoutBg, layoutTextColor: tmpl.defaults.layoutText }
          }));
        }
        setSaveMessage("Theme activated & applied!");
        setTimeout(() => setSaveMessage(""), 3000);
      } else {
        const data = await res.json() as { error?: string; requiresPro?: boolean };
        if (data.requiresPro) {
          setSaveMessage("Active Pro subscription required for premium themes.");
        } else {
          setSaveMessage(`Activation failed: ${data.error || "Unknown error"}`);
        }
      }
    } catch {
      setSaveMessage("Activation failed — check your connection");
    } finally {
      setPurchasing(false);
    }
  }, [planCode, theme.templateId, setTheme, setSections, setPurchasedThemes, setSaveMessage]);

  const applyTemplate = useCallback((templateId: string) => {
    const tmpl = TEMPLATES.find((t) => t.id === templateId);
    if (!tmpl) return;

    const isPro = planCode === "pro";
    const isPaidAndUnowned = !tmpl.isFree && !purchasedThemes.has(tmpl.id);

    if (isPaidAndUnowned && !isPro) {
      // Non-Pro: show preview + purchase modal flow
      if (!previewingPaidTheme) {
        setSavedThemeBeforePreview({ theme: { ...theme }, sections: { ...sections } });
      }
      setPreviewingPaidTheme(tmpl.id);
    } else {
      // Free, owned, or Pro → apply directly
      setPreviewingPaidTheme(null);
      setSavedThemeBeforePreview(null);
      // Pro users clicking a paid theme: auto-grant it
      if (isPaidAndUnowned && isPro) {
        handlePurchaseTheme(tmpl.id);
        return;
      }
    }

    setTheme((prev) => ({
      ...prev,
      templateId: tmpl.id,
      primaryColor: tmpl.defaults.primary,
      secondaryColor: tmpl.defaults.secondary,
      fontFamily: tmpl.defaults.font,
      menuStyle: tmpl.defaults.menuStyle,
      footerStyle: tmpl.defaults.footerStyle,
      cardStyle: tmpl.defaults.cardStyle,
      cardShadow: tmpl.defaults.cardShadow,
    }));
    setSections((prev) => ({
      ...prev,
      footer: {
        ...prev.footer,
        layoutBgColor: tmpl.defaults.layoutBg,
        layoutTextColor: tmpl.defaults.layoutText
      }
    }));
  }, [theme, sections, purchasedThemes, previewingPaidTheme, planCode, setTheme, setSections, handlePurchaseTheme]);

  const cancelPreview = useCallback(() => {
    if (savedThemeBeforePreview) {
      setTheme(savedThemeBeforePreview.theme);
      setSections(savedThemeBeforePreview.sections);
    }
    setPreviewingPaidTheme(null);
    setSavedThemeBeforePreview(null);
  }, [savedThemeBeforePreview, setTheme, setSections]);

  return {
    previewingPaidTheme,
    showPurchaseModal,
    setShowPurchaseModal,
    purchasing,
    applyTemplate,
    cancelPreview,
    handlePurchaseTheme,
  };
}
