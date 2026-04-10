import { CANVAS_H, CANVAS_W, getSafezoneForSide, type TshirtSide } from "./templates/tshirt";

export type EditorViewportMode = "mockup" | "focus";

type ViewportTransform = {
  zoom: number;
  panX: number;
  panY: number;
};

const SAFEZONE_FIT_PADDING = 0.82;

/** Extra space above/below safezone for the "A4 PRINT AREA" label + dimensions text */
const LABEL_SPACE_ABOVE = 28;
const LABEL_SPACE_BELOW = 16;

export function getViewportTransform(
  mode: EditorViewportMode,
  side: TshirtSide = "front",
): ViewportTransform {
  if (mode === "mockup") {
    return { zoom: 1, panX: 0, panY: 0 };
  }

  const safezone = getSafezoneForSide(side);
  const safezoneCenterX = safezone.x + safezone.width / 2;

  // Include the label text above the safezone in the effective area so
  // the zoom fits everything (label + dashed rect) within the canvas.
  const effectiveHeight = safezone.height + LABEL_SPACE_ABOVE + LABEL_SPACE_BELOW;
  const effectiveCenterY = (safezone.y - LABEL_SPACE_ABOVE) + effectiveHeight / 2;

  const zoom = Math.max(
    0.5,
    Math.min(
      3,
      Math.min(
        (CANVAS_W / safezone.width) * SAFEZONE_FIT_PADDING,
        (CANVAS_H / effectiveHeight) * SAFEZONE_FIT_PADDING,
      ),
    ),
  );

  return {
    zoom,
    panX: CANVAS_W / 2 - safezoneCenterX * zoom,
    panY: CANVAS_H / 2 - effectiveCenterY * zoom,
  };
}

export function getViewportCopy(mode: EditorViewportMode) {
  if (mode === "focus") {
    return {
      toggleLabel: "Show Full Mockup",
      badge: "Safe-zone focus",
      helper: "Fine-detail editing mode — the safe zone fills the canvas so you can work closer.",
      canvasMaxWidth: 1040,
    };
  }

  return {
    toggleLabel: "Focus Safe Zone",
    badge: "Mockup view",
    helper: "Preview your full product mockup, then switch to safe-zone focus for precise editing.",
    canvasMaxWidth: 860,
  };
}
