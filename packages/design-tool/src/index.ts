export { DesignTool } from "./DesignToolV2";
export type { DesignToolProps } from "./DesignToolV2";

export type {
  DesignElement,
  DesignState,
  TextElement,
  ImageElement,
  DesignObject,
  TextObject,
  ImageObject,
} from "./engine/types";

export type { CanvasHandle, FabricCanvasHandle } from "./canvas/DesignCanvasV2";

export {
  TSHIRT_COLORS,
  CHEST_SAFEZONE,
  CANVAS_W,
  CANVAS_H,
} from "./templates/tshirt";
export type { TshirtColor, Rect } from "./templates/tshirt";

export { MockupPreview } from "./preview/MockupPreview";

export { exportDesignAsPng, exportPrintArea } from "./export/exportDesignV2";


