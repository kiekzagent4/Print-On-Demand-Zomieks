import { useCallback } from "react";

type HapticPattern = "tap" | "success" | "error" | "warning";

const PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 30,
  success: [30, 50, 30],
  error: [100],
  warning: [50, 30, 50],
};

export function useHaptics() {
  const haptic = useCallback((pattern: HapticPattern = "tap") => {
    try {
      navigator.vibrate?.(PATTERNS[pattern]);
    } catch { /* vibrate not supported */ }
  }, []);

  return haptic;
}
