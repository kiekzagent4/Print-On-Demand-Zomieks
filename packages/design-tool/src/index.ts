export { DesignTool } from "./DesignToolV2";
export type { DesignToolProps } from "./DesignToolV2";

export type {
  DesignElement,
  DesignState,
  DesignExportPayload,
  TextElement,
  ImageElement,
  DesignObject,
  TextObject,
  ImageObject,
  ShapeObject,
  ShapeType,
  GradientFill,
  GradientStop,
  Fill,
  WarpType,
  ImageFilters,
} from "./engine/types";

export type { CanvasHandle, FabricCanvasHandle } from "./canvas/DesignCanvasV2";

export {
  TSHIRT_COLORS,
  CHEST_SAFEZONE,
  FRONT_SAFEZONE,
  BACK_SAFEZONE,
  TSHIRT_SAFEZONES,
  CANVAS_W,
  CANVAS_H,
  MOCKUP_EXPORT_SCALE,
  MOCKUP_EXPORT_W,
  MOCKUP_EXPORT_H,
  getSafezoneForSide,
} from "./templates/tshirt";
export type { TshirtColor, Rect, TshirtSide } from "./templates/tshirt";

export { MockupPreview } from "./preview/MockupPreview";

export { ColorWheel } from "./controls/ColorWheel";
export { FilterPanel } from "./controls/FilterPanel";
export { FONT_PAIRINGS } from "./fonts/fontPairings";
export type { FontPairing } from "./fonts/fontPairings";

export { exportDesignAsPng, exportPrintArea } from "./export/exportDesignV2";

