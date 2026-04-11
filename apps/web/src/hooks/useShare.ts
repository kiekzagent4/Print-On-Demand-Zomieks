import { useCallback } from "react";

export function useShare() {
  const share = useCallback(async (data: { title: string; text?: string; url: string }) => {
    if (navigator.share) {
      try {
        await navigator.share(data);
        return true;
      } catch (err) {
        if ((err as Error).name !== "AbortError") console.warn("[share] failed:", err);
        return false;
      }
    }
    // Fallback: copy URL to clipboard
    try {
      await navigator.clipboard.writeText(data.url);
      return true;
    } catch {
      return false;
    }
  }, []);

  const canShare = typeof navigator !== "undefined" && !!navigator.share;

  return { share, canShare };
}
