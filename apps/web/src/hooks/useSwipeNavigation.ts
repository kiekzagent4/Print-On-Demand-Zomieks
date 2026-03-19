import { useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";

/* ------------------------------------------------------------------ */
/*  useSwipeNavigation                                                  */
/*  Horizontal swipe detection for navigating between adjacent pages.   */
/*  Returns touch handlers to attach to a container element.            */
/* ------------------------------------------------------------------ */

interface SwipeConfig {
  /** Ordered list of page paths the user can swipe between */
  pages: string[];
  /** Current active path */
  currentPath: string;
  /** Minimum horizontal swipe distance in px (default: 80) */
  threshold?: number;
  /** Max vertical drift before swipe is cancelled (default: 60) */
  maxVerticalDrift?: number;
  /** Whether swipe navigation is enabled (default: true) */
  enabled?: boolean;
}

export function useSwipeNavigation({
  pages,
  currentPath,
  threshold = 80,
  maxVerticalDrift = 60,
  enabled = true,
}: SwipeConfig) {
  const navigate = useNavigate();
  const startX = useRef(0);
  const startY = useRef(0);
  const swiping = useRef(false);

  const onTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (!enabled) return;
      const touch = e.touches[0];
      startX.current = touch.clientX;
      startY.current = touch.clientY;
      swiping.current = true;
    },
    [enabled],
  );

  const onTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      if (!enabled || !swiping.current) return;
      swiping.current = false;

      const touch = e.changedTouches[0];
      const dx = touch.clientX - startX.current;
      const dy = Math.abs(touch.clientY - startY.current);

      // Ignore if too much vertical drift (user is scrolling)
      if (dy > maxVerticalDrift) return;
      // Ignore if swipe too short
      if (Math.abs(dx) < threshold) return;

      const currentIdx = pages.findIndex((p) => currentPath === p || currentPath.startsWith(p + "/"));
      if (currentIdx === -1) return;

      if (dx > 0 && currentIdx > 0) {
        // Swipe right → go to previous page
        navigate(pages[currentIdx - 1]);
      } else if (dx < 0 && currentIdx < pages.length - 1) {
        // Swipe left → go to next page
        navigate(pages[currentIdx + 1]);
      }
    },
    [enabled, maxVerticalDrift, threshold, pages, currentPath, navigate],
  );

  return { onTouchStart, onTouchEnd };
}

export default useSwipeNavigation;
