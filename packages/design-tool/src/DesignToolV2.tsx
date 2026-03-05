/* ------------------------------------------------------------------ *
 *  DesignTool — Native Canvas 2D product design editor                *
 *                                                                      *
 *  Composes:  ColorPicker · DesignCanvas (Canvas2D) · TextControls    *
 *             ImageUpload · ToolBar · pricing preview                 *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TSHIRT_COLORS } from "./templates/tshirt";
import { DesignCanvas, type CanvasHandle } from "./canvas/DesignCanvasV2";
import type { DesignObject, TextObject, DesignState } from "./engine/types";
import { ColorPicker } from "./controls/ColorPicker";
import { TextControls } from "./controls/TextControlsV2";
import { ImageUpload } from "./controls/ImageUpload";
import { ToolBar } from "./controls/ToolBar";

/* ------------------------------------------------------------------ *
 *  Public API                                                         *
 * ------------------------------------------------------------------ */

export type DesignToolProps = {
  basePrice: number;
  platformFeePercent: number;
  /** Called when the user clicks "Finish Design". */
  onDesignExport?: (blob: Blob, state: DesignState) => void;
  /** Called whenever the markup value changes. */
  onMarkupChange?: (markup: number) => void;
  /** Load a previously-saved design state. */
  initialState?: DesignState;
};

/* ------------------------------------------------------------------ *
 *  Constants                                                          *
 * ------------------------------------------------------------------ */

const MAX_HISTORY = 40;
const HISTORY_DEBOUNCE_MS = 300;

/* ------------------------------------------------------------------ *
 *  Component                                                          *
 * ------------------------------------------------------------------ */

export function DesignTool({
  basePrice,
  platformFeePercent,
  onDesignExport,
  onMarkupChange,
  initialState,
}: DesignToolProps) {
  /* ---- Refs ------------------------------------------------------- */

  const canvasHandle = useRef<CanvasHandle>(null!);

  /* ---- Core state ------------------------------------------------- */

  const [tshirtColor, setTshirtColor] = useState(
    initialState?.tshirtColor ?? TSHIRT_COLORS[0].hex,
  );
  const [markup, setMarkup] = useState(60);
  const [exporting, setExporting] = useState(false);
  const [exportDpi, setExportDpi] = useState(300); // C15
  const [showGrid, setShowGrid] = useState(false); // C14
  const [zoom, setZoomState] = useState(1); // C13

  /** Currently-selected design object. */
  const [selectedObject, setSelectedObject] = useState<DesignObject | null>(null);
  const [hasSelection, setHasSelection] = useState(false);

  /* ---- History (undo / redo via JSON snapshots with debounce) ----- */

  type Snapshot = { json: string; tshirtColor: string };

  const historyRef = useRef<Snapshot[]>([]);
  const historyIdx = useRef(-1);
  const [, forceRender] = useState(0);
  const historyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Take a snapshot of current canvas state and push to history, debounced. */
  const pushHistory = useCallback(() => {
    // Debounce — wait for user to stop making rapid changes (PERF-9)
    if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
    historyTimerRef.current = setTimeout(() => {
      if (!canvasHandle.current) return;
      const json = canvasHandle.current.toJSON();
      const snap: Snapshot = { json, tshirtColor };

      // Trim future states
      historyRef.current = historyRef.current.slice(0, historyIdx.current + 1);
      historyRef.current.push(snap);
      if (historyRef.current.length > MAX_HISTORY) historyRef.current.shift();
      historyIdx.current = historyRef.current.length - 1;
      forceRender((n) => n + 1);
    }, HISTORY_DEBOUNCE_MS);
  }, [tshirtColor]);

  /** Seed initial snapshot once canvas is ready. */
  const initialSnapshotTaken = useRef(false);
  useEffect(() => {
    if (initialSnapshotTaken.current) return;
    const t = setTimeout(() => {
      if (canvasHandle.current) {
        // Immediate (no debounce) for the initial snapshot
        const json = canvasHandle.current.toJSON();
        historyRef.current = [{ json, tshirtColor }];
        historyIdx.current = 0;
        initialSnapshotTaken.current = true;
        forceRender((n) => n + 1);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [tshirtColor]);

  const canUndo = historyIdx.current > 0;
  const canRedo = historyIdx.current < historyRef.current.length - 1;

  const onUndo = useCallback(async () => {
    if (historyIdx.current <= 0 || !canvasHandle.current) return;
    historyIdx.current--;
    const snap = historyRef.current[historyIdx.current];
    setTshirtColor(snap.tshirtColor);
    await canvasHandle.current.loadFromJSON(snap.json);
    setSelectedObject(null);
    setHasSelection(false);
    forceRender((n) => n + 1);
  }, []);

  const onRedo = useCallback(async () => {
    if (historyIdx.current >= historyRef.current.length - 1 || !canvasHandle.current)
      return;
    historyIdx.current++;
    const snap = historyRef.current[historyIdx.current];
    setTshirtColor(snap.tshirtColor);
    await canvasHandle.current.loadFromJSON(snap.json);
    setSelectedObject(null);
    setHasSelection(false);
    forceRender((n) => n + 1);
  }, []);

  /* ---- Load initial design if provided ---------------------------- */

  useEffect(() => {
    if (!initialState || !canvasHandle.current) return;
    // Parse the new format (objects array) or try legacy canvasJson
    const stateStr = (initialState as any).canvasJson ?? JSON.stringify({ objects: initialState.objects ?? [] });
    canvasHandle.current.loadFromJSON(stateStr);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- Selection tracking from canvas ----------------------------- */

  const handleSelectionChange = useCallback(
    (_has: boolean, obj: DesignObject | null) => {
      setHasSelection(_has);
      setSelectedObject(obj);
    },
    [],
  );

  const handleCanvasModified = useCallback(() => {
    pushHistory();
  }, [pushHistory]);

  /* ---- Element actions -------------------------------------------- */

  const onAddText = useCallback(() => {
    if (!canvasHandle.current) return;
    canvasHandle.current.addText();
    pushHistory();
  }, [pushHistory]);

  const onAddImage = useCallback(
    async (url: string, fileName: string) => {
      if (!canvasHandle.current) return;
      await canvasHandle.current.addImage(url, fileName);
      pushHistory();
    },
    [pushHistory],
  );

  const onDelete = useCallback(() => {
    if (!canvasHandle.current) return;
    canvasHandle.current.deleteSelected();
    setSelectedObject(null);
    setHasSelection(false);
    pushHistory();
  }, [pushHistory]);

  const onBringForward = useCallback(() => {
    if (!canvasHandle.current) return;
    canvasHandle.current.bringForward();
    pushHistory();
  }, [pushHistory]);

  const onSendBackward = useCallback(() => {
    if (!canvasHandle.current) return;
    canvasHandle.current.sendBackward();
    pushHistory();
  }, [pushHistory]);

  /* ---- C11: Alignment --------------------------------------------- */

  const onAlign = useCallback(
    (alignment: "left" | "centerH" | "right" | "top" | "centerV" | "bottom") => {
      if (!canvasHandle.current) return;
      canvasHandle.current.alignObject(alignment);
      pushHistory();
    },
    [pushHistory],
  );

  /* ---- C12: Duplicate --------------------------------------------- */

  const onDuplicate = useCallback(() => {
    if (!canvasHandle.current) return;
    canvasHandle.current.duplicateSelected();
    pushHistory();
  }, [pushHistory]);

  /* ---- C13: Zoom reset ------------------------------------------- */

  const onResetZoom = useCallback(() => {
    if (!canvasHandle.current) return;
    canvasHandle.current.resetView();
    setZoomState(1);
  }, []);

  /* ---- C14: Grid toggle ------------------------------------------ */

  const onToggleGrid = useCallback(() => {
    if (!canvasHandle.current) return;
    const next = !showGrid;
    setShowGrid(next);
    canvasHandle.current.setShowGrid(next);
  }, [showGrid]);

  /* ---- Text property updates ------------------------------------- */

  const onUpdateText = useCallback(
    (id: string, props: Partial<Omit<TextObject, "id" | "type">>) => {
      const engine = canvasHandle.current?.getEngine();
      if (!engine) return;
      engine.updateTextProps(id, props);
      // Re-fetch selected object for React state
      const updated = engine.getObject(id);
      if (updated) setSelectedObject({ ...updated });
    },
    [],
  );

  /* ---- Color change ----------------------------------------------- */

  const handleColorChange = useCallback(
    (hex: string) => {
      setTshirtColor(hex);
      requestAnimationFrame(() => pushHistory());
    },
    [pushHistory],
  );

  /* ---- Pricing ---------------------------------------------------- */

  const pricing = useMemo(() => {
    const salePrice = basePrice + markup;
    const fee = salePrice * (platformFeePercent / 100);
    const payout = salePrice - fee;
    return { salePrice, fee, payout };
  }, [basePrice, markup, platformFeePercent]);

  const handleMarkupChange = useCallback(
    (value: number) => {
      setMarkup(value);
      onMarkupChange?.(value);
    },
    [onMarkupChange],
  );

  /* ---- Export ----------------------------------------------------- */

  const handleExport = useCallback(async () => {
    if (!canvasHandle.current) return;
    setExporting(true);
    try {
      const blob = await canvasHandle.current.exportPrintArea(exportDpi);
      const state: DesignState = {
        objects: JSON.parse(canvasHandle.current.toJSON()).objects ?? [],
        tshirtColor,
      };
      onDesignExport?.(blob, state);
    } catch (err) {
      console.error("Design export failed:", err);
    } finally {
      setExporting(false);
    }
  }, [tshirtColor, onDesignExport, exportDpi]);

  /* ---- Keyboard shortcuts ----------------------------------------- */

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        onUndo();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === "y" || (e.key === "z" && e.shiftKey))) {
        e.preventDefault();
        onRedo();
      }
      // C12: Duplicate shortcut
      if ((e.ctrlKey || e.metaKey) && e.key === "d") {
        e.preventDefault();
        onDuplicate();
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (hasSelection) {
          e.preventDefault();
          onDelete();
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onUndo, onRedo, onDelete, onDuplicate, hasSelection]);

  /* ---- Render ----------------------------------------------------- */

  return (
    <div
      style={{
        display: "grid",
        gap: 16,
        gridTemplateColumns: "280px 1fr",
        alignItems: "start",
      }}
    >
      {/* LEFT PANEL — controls */}
      <div
        style={{
          display: "grid",
          gap: 14,
          padding: 14,
          background: "#fff",
          borderRadius: 14,
          border: "1px solid #e2e8f0",
          maxHeight: 700,
          overflowY: "auto",
        }}
      >
        <ColorPicker selectedColor={tshirtColor} onColorChange={handleColorChange} />

        <hr style={{ border: "none", borderTop: "1px solid #e2e8f0", margin: 0 }} />

        <TextControls
          selectedObject={selectedObject}
          onAddText={onAddText}
          onModified={handleCanvasModified}
          onUpdateText={onUpdateText}
        />

        <hr style={{ border: "none", borderTop: "1px solid #e2e8f0", margin: 0 }} />

        <ImageUpload onAddImage={onAddImage} />

        <hr style={{ border: "none", borderTop: "1px solid #e2e8f0", margin: 0 }} />

        {/* Markup / pricing */}
        <div style={{ display: "grid", gap: 4 }}>
          <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "#4b5563" }}>
            Markup (R)
          </label>
          <input
            type="number"
            min={0}
            value={markup}
            onChange={(e) => handleMarkupChange(Number(e.target.value))}
            style={{
              border: "1px solid #d0d7f4",
              borderRadius: 8,
              padding: "6px 8px",
              fontSize: "0.85rem",
              width: "100%",
              boxSizing: "border-box",
            }}
          />
          <div style={{ fontSize: "0.8rem", color: "#64748b", display: "grid", gap: 2 }}>
            <span>Sale price: <strong>R{pricing.salePrice.toFixed(2)}</strong></span>
            <span>Platform fee ({platformFeePercent}%): R{pricing.fee.toFixed(2)}</span>
            <span style={{ color: "#16a34a", fontWeight: 600 }}>
              Your profit: R{pricing.payout.toFixed(2)}
            </span>
          </div>
        </div>

        <hr style={{ border: "none", borderTop: "1px solid #e2e8f0", margin: 0 }} />

        {/* C15: Export quality selector */}
        <div style={{ display: "grid", gap: 4 }}>
          <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "#4b5563" }}>
            Export Quality
          </label>
          <select
            value={exportDpi}
            onChange={(e) => setExportDpi(Number(e.target.value))}
            style={{
              border: "1px solid #d0d7f4",
              borderRadius: 8,
              padding: "6px 8px",
              fontSize: "0.85rem",
              width: "100%",
              boxSizing: "border-box",
              background: "#fff",
            }}
          >
            <option value={150}>Preview (150 DPI — 1240×1752 px)</option>
            <option value={300}>Print Quality (300 DPI — 2480×3503 px)</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={exporting}
          style={{
            background: exporting ? "#94a3b8" : "#16a34a",
            color: "#fff",
            border: "none",
            borderRadius: 10,
            padding: "10px 16px",
            cursor: exporting ? "wait" : "pointer",
            fontWeight: 700,
            fontSize: "0.9rem",
          }}
        >
          {exporting ? "Exporting…" : "✓ Finish Design"}
        </button>
      </div>

      {/* RIGHT PANEL — canvas + toolbar */}
      <div style={{ display: "grid", gap: 8 }}>
        <ToolBar
          hasSelection={hasSelection}
          canUndo={canUndo}
          canRedo={canRedo}
          onDelete={onDelete}
          onUndo={onUndo}
          onRedo={onRedo}
          onBringForward={onBringForward}
          onSendBackward={onSendBackward}
          onAlign={onAlign}
          onDuplicate={onDuplicate}
          showGrid={showGrid}
          onToggleGrid={onToggleGrid}
          zoom={zoom}
          onResetZoom={onResetZoom}
        />

        <DesignCanvas
          ref={canvasHandle}
          tshirtColor={tshirtColor}
          onSelectionChange={handleSelectionChange}
          onModified={handleCanvasModified}
        />

        <p
          style={{
            fontSize: "0.72rem",
            color: "#94a3b8",
            textAlign: "center",
            margin: 0,
          }}
        >
          Click to select · Drag to move · Corner handles to resize · Rotate via handle ·
          Double-click text to edit · Ctrl+D to duplicate · Ctrl+Scroll to zoom ·
          Design is confined to the chest print area
        </p>
      </div>
    </div>
  );
}
