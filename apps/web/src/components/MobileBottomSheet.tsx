import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useMotionValue, useTransform, type PanInfo } from "framer-motion";

/* ------------------------------------------------------------------ */
/*  MobileBottomSheet                                                   */
/*  A native-feel draggable bottom sheet with snap points, backdrop,    */
/*  drag handle, and velocity-based dismiss.                            */
/* ------------------------------------------------------------------ */

export interface BottomSheetProps {
  /** Whether the sheet is open */
  open: boolean;
  /** Called when the sheet is dismissed (drag-down or backdrop tap) */
  onDismiss: () => void;
  /** Snap points as fractions of viewport height (e.g. [0.3, 0.6, 0.9]) */
  snapPoints?: number[];
  /** Which snap point index to open at (default: 0 = first/smallest) */
  initialSnap?: number;
  /** Title shown in the sheet header (optional) */
  title?: string;
  /** Contents */
  children: React.ReactNode;
  /** z-index for the sheet (default: 100) */
  zIndex?: number;
  /** Whether to show the backdrop overlay (default: true) */
  showBackdrop?: boolean;
}

const DISMISS_VELOCITY = 500; // px/s threshold for velocity-dismiss
const DISMISS_THRESHOLD = 0.35; // fraction of current height to trigger dismiss

export function MobileBottomSheet({
  open,
  onDismiss,
  snapPoints = [0.5, 0.9],
  initialSnap = 0,
  title,
  children,
  zIndex = 300,
  showBackdrop = true,
}: BottomSheetProps) {
  const [currentSnap, setCurrentSnap] = useState(initialSnap);
  const containerRef = useRef<HTMLDivElement>(null);
  const y = useMotionValue(0);
  const backdropOpacity = useTransform(y, [0, window.innerHeight * 0.5], [1, 0]);

  // Reset snap when opened
  useEffect(() => {
    if (open) {
      setCurrentSnap(initialSnap);
      y.set(0);
    }
  }, [open, initialSnap, y]);

  const currentHeight = snapPoints[currentSnap] ?? snapPoints[0];
  const sheetHeight = currentHeight * window.innerHeight;

  const handleDragEnd = useCallback(
    (_: unknown, info: PanInfo) => {
      const vy = info.velocity.y;
      const dy = info.offset.y;

      // Fast flick down → dismiss
      if (vy > DISMISS_VELOCITY) {
        onDismiss();
        return;
      }
      // Fast flick up → expand to next snap
      if (vy < -DISMISS_VELOCITY) {
        const next = Math.min(currentSnap + 1, snapPoints.length - 1);
        setCurrentSnap(next);
        return;
      }

      // Slow drag: find nearest snap or dismiss
      const currentPx = sheetHeight;
      const draggedTo = currentPx - dy;
      const draggedFraction = draggedTo / window.innerHeight;

      // If dragged below dismiss threshold → dismiss
      if (draggedFraction < snapPoints[0] * DISMISS_THRESHOLD) {
        onDismiss();
        return;
      }

      // Find nearest snap point
      let nearest = 0;
      let minDist = Infinity;
      for (let i = 0; i < snapPoints.length; i++) {
        const dist = Math.abs(snapPoints[i] - draggedFraction);
        if (dist < minDist) {
          minDist = dist;
          nearest = i;
        }
      }
      setCurrentSnap(nearest);
    },
    [currentSnap, onDismiss, sheetHeight, snapPoints],
  );

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          {showBackdrop && (
            <motion.div
              key="bs-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onDismiss}
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(0,0,0,0.35)",
                zIndex: zIndex - 1,
                opacity: backdropOpacity,
              }}
            />
          )}

          {/* Sheet */}
          <motion.div
            ref={containerRef}
            key="bs-sheet"
            initial={{ y: "100%" }}
            animate={{ y: 0, height: sheetHeight }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 300, mass: 0.8 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.4 }}
            onDragEnd={handleDragEnd}
            style={{
              position: "fixed",
              bottom: 0,
              left: 0,
              right: 0,
              zIndex,
              background: "#fff",
              borderRadius: "16px 16px 0 0",
              boxShadow: "0 -8px 32px rgba(0,0,0,0.12)",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              touchAction: "none",
              y,
            }}
          >
            {/* Drag handle */}
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                padding: "10px 0 4px",
                cursor: "grab",
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  width: 36,
                  height: 5,
                  borderRadius: 3,
                  background: "rgba(0,0,0,0.18)",
                }}
              />
            </div>

            {/* Header */}
            {title && (
              <div
                style={{
                  padding: "4px 16px 10px",
                  fontWeight: 700,
                  fontSize: "1rem",
                  color: "#1e293b",
                  flexShrink: 0,
                }}
              >
                {title}
              </div>
            )}

            {/* Content */}
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                overflowX: "hidden",
                WebkitOverflowScrolling: "touch",
                padding: "0 16px 16px",
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {children}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export default MobileBottomSheet;
