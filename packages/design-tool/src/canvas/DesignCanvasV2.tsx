/* ------------------------------------------------------------------ *
 *  DesignCanvas — React wrapper around the native Canvas 2D engine    *
 *                                                                      *
 *  Uses dual stacked canvases:                                        *
 *   - Bottom: scaffold (t-shirt, background, safezone)                *
 *   - Top:    user objects + selection chrome + snap guides            *
 * ------------------------------------------------------------------ */

import {
  useEffect,
  useRef,
  useImperativeHandle,
  forwardRef,
  useState,
  useCallback,
} from "react";
import { CANVAS_W, CANVAS_H, CHEST_SAFEZONE, type Rect } from "../templates/tshirt";
import { CanvasEngine } from "../engine/CanvasEngine";
import { usePointerInteraction } from "../engine/usePointerInteraction";
import type { DesignObject, TextObject, ShapeType } from "../engine/types";
import { exportToSVG } from "../engine/exportSVG";
import { DESIGN_FONT_OPTIONS, ensureGoogleFontsLoaded } from "../fonts/googleFonts";
import { getViewportTransform, type EditorViewportMode } from "../viewModes";

/* ------------------------------------------------------------------ *
 *  Public handle                                                      *
 * ------------------------------------------------------------------ */

export type CanvasHandle = {
  getEngine: () => CanvasEngine | null;
  toJSON: () => string;
  loadFromJSON: (json: string) => Promise<void>;
  addText: () => void;
  addImage: (url: string, fileName: string) => Promise<void>;
  addShape: (shapeType: ShapeType) => void;
  deleteSelected: () => void;
  bringForward: () => void;
  sendBackward: () => void;
  /** Export only the print area at specified DPI (default 300). */
  exportPrintArea: (dpi?: number) => Promise<Blob>;
  /** Export full mockup. */
  exportFullMockup: () => Promise<Blob>;
  /** Export realistic mockup with fabric displacement. */
  exportRealisticMockup: () => Promise<Blob>;
  /** C11: Align selected object within safezone. */
  alignObject: (alignment: "left" | "centerH" | "right" | "top" | "centerV" | "bottom") => void;
  /** C12: Duplicate selected object. */
  duplicateSelected: () => void;
  /** C13: Zoom control. */
  setZoom: (zoom: number) => void;
  getZoom: () => number;
  resetView: () => void;
  /** C14: Grid toggle. */
  setShowGrid: (show: boolean) => void;
  getShowGrid: () => boolean;
  /** Export design as SVG string. */
  exportSVG: () => string;
  /** F3: Select all visible objects. */
  selectAll: () => void;
};

/* ----------- Compat alias (matches old Fabric handle name) -------- */
export type FabricCanvasHandle = CanvasHandle;

/* ------------------------------------------------------------------ *
 *  Props                                                              *
 * ------------------------------------------------------------------ */

type DesignCanvasProps = {
  tshirtColor: string;
  sideView?: "front" | "back";
  presentationMode?: EditorViewportMode;
  maxDisplayWidth?: number;
  safezones?: Record<string, Rect> | null;
  mockupImages?: Record<string, string> | null;
  onSelectionChange?: (hasSelection: boolean, obj: DesignObject | null) => void;
  onModified?: () => void;
  onZoomChange?: (zoom: number) => void;
};

/* ------------------------------------------------------------------ *
 *  Inline text editing overlay                                        *
 * ------------------------------------------------------------------ */

function InlineTextEditor({
  obj,
  engine,
  onDone,
}: {
  obj: TextObject;
  engine: CanvasEngine;
  onDone: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null!);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  const sz = CHEST_SAFEZONE;
  const canvasEl = (engine as any).userCanvas as HTMLCanvasElement;
  const rect = canvasEl?.getBoundingClientRect();
  const scaleX = rect ? rect.width / CANVAS_W : 1;
  const scaleY = rect ? rect.height / CANVAS_H : 1;

  return (
    <textarea
      ref={ref}
      defaultValue={obj.text}
      onBlur={(e) => {
        engine.updateTextProps(obj.id, { text: e.target.value });
        onDone();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      style={{
        position: "absolute",
        left: (obj.x - obj.width * obj.scaleX / 2) * scaleX,
        top: (obj.y - obj.height * obj.scaleY / 2) * scaleY,
        width: Math.max(obj.width * obj.scaleX * scaleX, 60),
        minHeight: obj.height * obj.scaleY * scaleY,
        fontSize: obj.fontSize * Math.min(scaleX, scaleY) * obj.scaleX,
        fontFamily: obj.fontFamily,
        fontWeight: obj.fontWeight,
        fontStyle: obj.fontStyle,
        color: obj.fill,
        textAlign: obj.textAlign,
        background: "rgba(255,255,255,0.92)",
        border: "2px solid #4f46e5",
        borderRadius: 4,
        padding: "2px 4px",
        resize: "none",
        outline: "none",
        zIndex: 100,
        boxSizing: "border-box",
        lineHeight: obj.lineHeight ?? 1.25,
        transform: `rotate(${obj.rotation}rad)`,
        transformOrigin: "top left",
      }}
    />
  );
}

/* ------------------------------------------------------------------ *
 *  Component                                                          *
 * ------------------------------------------------------------------ */

export const DesignCanvas = forwardRef<CanvasHandle, DesignCanvasProps>(
  function DesignCanvas({
    tshirtColor,
    sideView = "front",
    presentationMode = "mockup",
    maxDisplayWidth,
    safezones,
    mockupImages,
    onSelectionChange,
    onModified,
    onZoomChange,
  }, ref) {
    const scaffoldRef = useRef<HTMLCanvasElement>(null!);
    const userRef = useRef<HTMLCanvasElement>(null!);
    const engineRef = useRef<CanvasEngine | null>(null);
    const [engine, setEngine] = useState<CanvasEngine | null>(null);
    const [editingTextId, setEditingTextId] = useState<string | null>(null);
    const presentationModeRef = useRef<EditorViewportMode>(presentationMode);

    const applyViewportMode = useCallback((mode: EditorViewportMode) => {
      const currentEngine = engineRef.current;
      if (!currentEngine) return;

      const { zoom, panX, panY } = getViewportTransform(mode, sideView);
      currentEngine.resetView();
      if (mode === "focus") {
        currentEngine.setZoom(zoom);
        currentEngine.setPan(panX, panY);
      }
      onZoomChange?.(currentEngine.getZoom());
    }, [onZoomChange, sideView]);

    /* ---- Initialise engine ---------------------------------------- */

    useEffect(() => {
      const eng = new CanvasEngine(scaffoldRef.current, userRef.current);
      eng.setTshirtColor(tshirtColor);
      engineRef.current = eng;
      setEngine(eng);

      ensureGoogleFontsLoaded();

      eng.onSelectionChange = (_id, obj) => {
        onSelectionChange?.(!!_id, obj);
      };

      eng.onModified = () => onModified?.();

      // A3: Preload priority fonts before first render (don't wait for all 43)
      if (typeof document !== "undefined" && document.fonts) {
        const priorityFonts = DESIGN_FONT_OPTIONS.slice(0, 8);
        const loads = priorityFonts.map((font) =>
          document.fonts.load(`16px ${font.cssValue}`).catch(() => {}),
        );
        Promise.all(loads).then(() => {
          eng.remeasureAllText();
          eng.markAllDirty();
        });
        // Load remaining fonts in background, remeasure when ready
        const rest = DESIGN_FONT_OPTIONS.slice(8);
        if (rest.length > 0) {
          Promise.all(rest.map((f) => document.fonts.load(`16px ${f.cssValue}`).catch(() => {}))).then(() => {
            eng.remeasureAllText();
            eng.markAllDirty();
          });
        }
      }

      return () => {
        eng.dispose();
        engineRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /* ---- Update tshirt colour and side ----------------------------- */

    useEffect(() => {
      if (engine) {
        engine.setTshirtColor(tshirtColor);
      }
    }, [engine, tshirtColor]);

      useEffect(() => {
        if (engine) {
          engine.setSideView(sideView);
        }
      }, [engine, sideView]);

    useEffect(() => {
      if (engine) {
        engine.setCustomSafezones(safezones ?? null);
      }
    }, [engine, safezones]);

    useEffect(() => {
      if (engine) {
        engine.setMockupImages(mockupImages ?? null);
      }
    }, [engine, mockupImages]);

    useEffect(() => {
      presentationModeRef.current = presentationMode;
      applyViewportMode(presentationMode);
    }, [applyViewportMode, presentationMode, sideView]);

    /* ---- Pointer interactions ------------------------------------- */

    const handleModified = useCallback(() => {
      onModified?.();
    }, [onModified]);

    const handleTextEdit = useCallback((objectId: string) => {
      setEditingTextId(objectId);
    }, []);

    usePointerInteraction(userRef, {
      engine,
      onModified: handleModified,
      onTextEdit: handleTextEdit,
    });

    /* ---- C13: Zoom via Ctrl+Wheel --------------------------------- */

    useEffect(() => {
      const canvas = userRef.current;
      if (!canvas || !engine) return;

        const handleWheel = (e: WheelEvent) => {
          if (!e.ctrlKey && !e.metaKey) return;
          e.preventDefault();
          const delta = -e.deltaY * 0.002;
          const newZoom = engine.getZoom() + delta;
          const [cx, cy] = engine.canvasCoord(e.clientX, e.clientY);
          engine.setZoom(newZoom, cx, cy);
          onZoomChange?.(engine.getZoom());
        };

      canvas.addEventListener("wheel", handleWheel, { passive: false });
      return () => canvas.removeEventListener("wheel", handleWheel);
    }, [engine]);

    /* ---- Imperative handle ---------------------------------------- */

    useImperativeHandle(ref, () => ({
      getEngine: () => engineRef.current,

      toJSON: () => engineRef.current?.toJSON() ?? "{}",

      loadFromJSON: async (json: string) => {
        if (!engineRef.current) return;
        await engineRef.current.loadFromJSON(json);
      },

      addText: () => {
        if (!engineRef.current) return;
        engineRef.current.addText();
      },

      addImage: async (url: string, fileName: string) => {
        if (!engineRef.current) return;
        await engineRef.current.addImage(url, fileName);
      },

      addShape: (shapeType: ShapeType) => {
        if (!engineRef.current) return;
        engineRef.current.addShape(shapeType);
      },

      deleteSelected: () => {
        if (!engineRef.current) return;
        engineRef.current.deleteSelected();
      },

      bringForward: () => {
        if (!engineRef.current) return;
        engineRef.current.bringForward();
      },

      sendBackward: () => {
        if (!engineRef.current) return;
        engineRef.current.sendBackward();
      },

      exportPrintArea: (dpi = 300) => {
        if (!engineRef.current) return Promise.reject(new Error("No engine"));
        return engineRef.current.exportPrintArea(dpi);
      },

      exportFullMockup: () => {
        if (!engineRef.current) return Promise.reject(new Error("No engine"));
        return engineRef.current.exportFullMockup();
      },

      exportRealisticMockup: () => {
        if (!engineRef.current) return Promise.reject(new Error("No engine"));
        return engineRef.current.exportRealisticMockup();
      },

      // C11: Alignment
      alignObject: (alignment) => {
        if (!engineRef.current) return;
        engineRef.current.alignObject(alignment);
      },

      // C12: Duplicate
      duplicateSelected: () => {
        if (!engineRef.current) return;
        engineRef.current.duplicateSelected();
      },

      // C13: Zoom
      setZoom: (zoom: number) => {
        if (!engineRef.current) return;
        engineRef.current.setZoom(zoom);
        onZoomChange?.(engineRef.current.getZoom());
      },
      getZoom: () => engineRef.current?.getZoom() ?? 1,
      resetView: () => applyViewportMode(presentationModeRef.current),

      // C14: Grid
      setShowGrid: (show: boolean) => {
        if (!engineRef.current) return;
        engineRef.current.setShowGrid(show);
      },
      getShowGrid: () => engineRef.current?.getShowGrid() ?? false,

      // SVG Export
      exportSVG: () => {
        if (!engineRef.current) return "<svg></svg>";
        const objects = engineRef.current.getObjects();
        return exportToSVG(objects);
      },

      // F3: Select all
      selectAll: () => {
        if (!engineRef.current) return;
        engineRef.current.selectAll();
      },
    }));

    /* ---- Render --------------------------------------------------- */

    const editingObj = editingTextId
      ? (engine?.getObject(editingTextId) as TextObject | undefined)
      : undefined;

    /* ---- Sync canvas buffer to actual CSS display size ------------- */
    const containerRef = useRef<HTMLDivElement>(null!);
    useEffect(() => {
      if (!engine || !containerRef.current) return;
      const ro = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const cssWidth = entry.contentRect.width;
        if (cssWidth > 0) {
          engine.setDisplayScale(cssWidth / CANVAS_W);
        }
      });
      ro.observe(containerRef.current);
      // Initial sync
      const initW = containerRef.current.clientWidth;
      if (initW > 0) engine.setDisplayScale(initW / CANVAS_W);
      return () => ro.disconnect();
    }, [engine]);

    return (
      <div
        ref={containerRef}
        style={{
          position: "relative",
          width: "100%",
          maxWidth: maxDisplayWidth ?? CANVAS_W,
        }}
      >
        {/* Scaffold layer (bottom) */}
        <canvas
          ref={scaffoldRef}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          style={{
            width: "100%",
            height: "auto",
            borderRadius: 0,
            display: "block",
            userSelect: "none",
            WebkitUserDrag: "none",
            pointerEvents: "none",
          } as React.CSSProperties}
        />

        {/* User objects layer (top) — receives all pointer events */}
        <canvas
          ref={userRef}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          onContextMenu={(e) => e.preventDefault()}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: "auto",
            borderRadius: 0,
            touchAction: "none",
            cursor: "default",
            userSelect: "none",
            WebkitUserDrag: "none",
          } as React.CSSProperties}
        />

        {/* Inline text editor overlay */}
        {editingObj && engine && (
          <InlineTextEditor
            obj={editingObj}
            engine={engine}
            onDone={() => {
              setEditingTextId(null);
              onModified?.();
              engine.markDirty();
            }}
          />
        )}
      </div>
    );
  },
);
