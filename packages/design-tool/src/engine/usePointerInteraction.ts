/* ------------------------------------------------------------------ *
 *  usePointerInteraction — hook for drag / resize / rotate            *
 *                                                                      *
 *  Features:                                                           *
 *   - RAF-throttled pointermove (PERF-6)                              *
 *   - Snap-to-centre alignment guides (UX-1)                          *
 *   - Safezone hard-clamping                                          *
 *   - Proportional corner resize                                      *
 *   - Rotation via handle                                             *
 *   - Double-click text → inline edit                                 *
 * ------------------------------------------------------------------ */

import { useEffect, useRef, useCallback } from "react";
import type { CanvasEngine } from "./CanvasEngine";
import type { HandleType, DesignObject } from "./types";
import { hitTest } from "./hitTest";
import { CANVAS_W, CANVAS_H } from "../templates/tshirt";

interface PointerInteractionOptions {
  engine: CanvasEngine | null;
  /** Callback when an object is modified (for undo history). */
  onModified?: () => void;
  /** Callback when a text object is double-clicked for inline edit. */
  onTextEdit?: (objectId: string) => void;
}

export function usePointerInteraction(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  options: PointerInteractionOptions,
): void {
  const { engine, onModified, onTextEdit } = options;

  // Interaction state tracked in refs for perf (no re-renders during drag)
  const dragging = useRef(false);
  const activeHandle = useRef<HandleType>(null);
  const activeObjectId = useRef<string | null>(null);
  const dragStart = useRef<{ x: number; y: number; objX: number; objY: number }>({ x: 0, y: 0, objX: 0, objY: 0 });
  const scaleStart = useRef<{ scaleX: number; scaleY: number; dist: number }>({ scaleX: 1, scaleY: 1, dist: 1 });
  const rotateStart = useRef<{ startAngle: number; objRotation: number }>({ startAngle: 0, objRotation: 0 });
  const rafPending = useRef(false);
  const lastPointer = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  /** Cached canvas rect from pointer-down — prevents layout-shift coordinate mismatch during drag */
  const cachedRect = useRef<DOMRect | null>(null);
  const lastClickTime = useRef(0);
  const lastClickId = useRef<string | null>(null);
  /** Whether we're in marquee mode (dragging on empty space). */
  const marqueeMode = useRef(false);
  const marqueeStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  /** Whether we're dragging a multi-selected group. */
  const multiDrag = useRef(false);
  const multiDragStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handlePointerDown = useCallback((e: PointerEvent) => {
    if (!engine) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Cache canvas rect at pointer-down to prevent layout-shift during drag
    // (selecting an object can show properties panel, changing canvas container width)
    cachedRect.current = canvas.getBoundingClientRect();

    const [cx, cy] = engine.canvasCoord(e.clientX, e.clientY);

    // Item 11: Eyedropper mode — sample color and return to select mode
    if (engine.getToolMode?.() === "eyedropper") {
      const color = engine.sampleColorAt(cx, cy);
      // Apply to selected object (fill) or just return the color
      const sel = engine.getSelectedObject?.();
      if (sel?.type === "shape") {
        engine.updateObject(sel.id, { fill: color });
      } else if (sel?.type === "text") {
        engine.updateObject(sel.id, { fill: color });
      }
      engine.setToolMode("select");
      return;
    }

    const result = hitTest(cx, cy, engine.getObjects(), engine.getSelectedId(), engine.getDpr());

    // Double-click / double-tap detection
    const now = Date.now();
    if (result.objectId && result.objectId === lastClickId.current && now - lastClickTime.current < 350) {
      const obj = engine.getObject(result.objectId);
      if (obj?.type === "text") {
        // Text: inline edit
        onTextEdit?.(result.objectId);
        lastClickTime.current = 0;
        return;
      }
      // Non-text object: double-tap zoom to element
      if (obj) {
        const objCx = obj.x;
        const objCy = obj.y;
        const targetZoom = engine.getZoom() < 1.8 ? 2.5 : 1;
        engine.setZoom(targetZoom);
        // Center the viewport on the object
        engine.setPan(
          CANVAS_W / 2 - objCx * targetZoom,
          CANVAS_H / 2 - objCy * targetZoom,
        );
        lastClickTime.current = 0;
        return;
      }
    }
    // Double-tap empty space → reset view (instead of zoom, which caused accidental panning)
    if (!result.objectId && lastClickId.current === null && now - lastClickTime.current < 350) {
      engine.resetView();
      lastClickTime.current = 0;
      return;
    }
    lastClickTime.current = now;
    lastClickId.current = result.objectId;

    if (!result.objectId) {
      if (!e.shiftKey) {
        engine.clearSelection();
      }
      // Start marquee selection
      marqueeMode.current = true;
      marqueeStart.current = { x: cx, y: cy };
      dragging.current = true;
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }

    // Shift+Click: toggle multi-selection
    if (e.shiftKey) {
      engine.toggleSelection(result.objectId);
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }

    // If clicking on an already multi-selected object, start group drag (skip if locked)
    const selectedIds = engine.getSelectedIds();
    const clickedObj = engine.getObject(result.objectId);
    if (selectedIds.size > 1 && selectedIds.has(result.objectId) && result.handle === "body" && !clickedObj?.locked) {
      multiDrag.current = true;
      multiDragStart.current = { x: cx, y: cy };
      dragging.current = true;
      engine.beginInteraction();
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }

    engine.selectObject(result.objectId);

    // If selectObject expanded to a group (multiple selected) and we're on the body,
    // start multi-drag immediately so the whole group moves together.
    const updatedIds = engine.getSelectedIds();
    const clickedObjCheck = engine.getObject(result.objectId);
    if (updatedIds.size > 1 && result.handle === "body" && !clickedObjCheck?.locked) {
      multiDrag.current = true;
      multiDragStart.current = { x: cx, y: cy };
      dragging.current = true;
      engine.beginInteraction();
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }

    activeObjectId.current = result.objectId;
    activeHandle.current = result.handle;
    dragging.current = true;
    engine.beginInteraction(); // D4: drop to low-res during drag

    const obj = engine.getObject(result.objectId);
    if (!obj) return;

    if (result.handle === "body" || result.handle === null) {
      dragStart.current = { x: cx, y: cy, objX: obj.x, objY: obj.y };
    } else if (result.handle === "rotate") {
      const angle = Math.atan2(cy - obj.y, cx - obj.x);
      rotateStart.current = { startAngle: angle, objRotation: obj.rotation };
    } else {
      // Corner or edge resize — store start values
      const dist = Math.hypot(cx - obj.x, cy - obj.y);
      scaleStart.current = { scaleX: obj.scaleX, scaleY: obj.scaleY, dist: dist || 1 };
      dragStart.current = { x: cx, y: cy, objX: obj.x, objY: obj.y };
    }

    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  }, [engine, canvasRef, onTextEdit]);

  const processMove = useCallback(() => {
    rafPending.current = false;
    if (!engine || !dragging.current) return;

    const { x: cx, y: cy } = lastPointer.current;

    // Marquee selection mode
    if (marqueeMode.current) {
      engine.setMarquee(marqueeStart.current.x, marqueeStart.current.y, cx, cy);
      return;
    }

    // Multi-drag mode
    if (multiDrag.current) {
      const dx = cx - multiDragStart.current.x;
      const dy = cy - multiDragStart.current.y;
      engine.moveSelectedObjects(dx, dy);
      multiDragStart.current = { x: cx, y: cy };
      engine.markDirty();
      return;
    }

    if (!activeObjectId.current) return;
    const obj = engine.getObject(activeObjectId.current);
    if (!obj) return;

    const handle = activeHandle.current;

    if (handle === "body" || handle === null) {
      // F12: Skip drag if position locked
      if (obj.locked || obj.lockPosition) return;
      // Drag
      let newX = dragStart.current.objX + (cx - dragStart.current.x);
      let newY = dragStart.current.objY + (cy - dragStart.current.y);

      // C14: Grid snapping (when grid is enabled)
      if (engine.getShowGrid()) {
        const snapped = engine.snapToGrid(newX, newY);
        newX = snapped.x;
        newY = snapped.y;
      }

      // Compute snap guides
      const tempObj = { ...obj, x: newX, y: newY };
      const snap = engine.computeSnapGuides(tempObj as DesignObject);
      newX += snap.dx;
      newY += snap.dy;

      engine.moveObject(obj.id, newX, newY);
      engine.clampToSafezone(obj);
    } else if (handle === "rotate") {
      // F12: Skip rotation if locked
      if (obj.locked || obj.lockRotation) return;
      const angle = Math.atan2(cy - obj.y, cx - obj.x);
      let newRotation = rotateStart.current.objRotation + (angle - rotateStart.current.startAngle);

      // Snap to 0°, 90°, 180°, 270° (within 5°)
      const snapAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2, -Math.PI];
      const snapLabels = ["0°", "90°", "180°", "270°", "180°"];
      let snapped = false;
      for (let i = 0; i < snapAngles.length; i++) {
        if (Math.abs(newRotation - snapAngles[i]) < 0.087) { // ~5 degrees
          newRotation = snapAngles[i];
          // B10: Show snap-angle tooltip
          const corners = engine.getObject(obj.id);
          if (corners) {
            engine.showSnapAngle(snapLabels[i], [obj.x, obj.y - (obj.height * obj.scaleY) / 2 - 40]);
          }
          snapped = true;
          break;
        }
      }
      if (!snapped) {
        engine.clearSnapAngle();
      }

      engine.rotateObject(obj.id, newRotation);
    } else if (handle === "mt" || handle === "mb" || handle === "ml" || handle === "mr") {
      // F12: Skip resize if locked
      if (obj.locked || obj.lockSize) return;
      // Edge resize (single-axis)
      // Transform pointer delta into object's local (un-rotated) frame
      const cos = Math.cos(-obj.rotation);
      const sin = Math.sin(-obj.rotation);
      const rawDx = cx - dragStart.current.x;
      const rawDy = cy - dragStart.current.y;
      const localDx = rawDx * cos - rawDy * sin;
      const localDy = rawDx * sin + rawDy * cos;

      if (handle === "mt" || handle === "mb") {
        // Vertical edge → change scaleY only
        const sign = handle === "mb" ? 1 : -1;
        const halfH = obj.height * scaleStart.current.scaleY / 2;
        const newHalfH = Math.max(5, halfH + sign * localDy);
        engine.resizeObject(obj.id, scaleStart.current.scaleX, (newHalfH / halfH) * scaleStart.current.scaleY);
      } else {
        // Horizontal edge → change scaleX only
        const sign = handle === "mr" ? 1 : -1;
        const halfW = obj.width * scaleStart.current.scaleX / 2;
        const newHalfW = Math.max(5, halfW + sign * localDx);
        engine.resizeObject(obj.id, (newHalfW / halfW) * scaleStart.current.scaleX, scaleStart.current.scaleY);
      }
      engine.clampScaleToSafezone(obj);
    } else {
      // F12: Skip resize if locked
      if (obj.locked || obj.lockSize) return;
      // Corner resize (proportional)
      const dist = Math.hypot(cx - obj.x, cy - obj.y);
      const ratio = dist / scaleStart.current.dist;
      const newScaleX = scaleStart.current.scaleX * ratio;
      const newScaleY = scaleStart.current.scaleY * ratio;
      engine.resizeObject(obj.id, newScaleX, newScaleY);
      engine.clampScaleToSafezone(obj);
    }

    engine.markDirty();
  }, [engine]);

  const handlePointerMove = useCallback((e: PointerEvent) => {
    if (!engine || !dragging.current) return;

    // Use cached rect from pointer-down to prevent coordinate jump from layout shifts
    // (e.g. properties panel appearing after object selection changes container width)
    let cx: number, cy: number;
    if (cachedRect.current) {
      const rect = cachedRect.current;
      const scaleX = CANVAS_W / rect.width;
      const scaleY = CANVAS_H / rect.height;
      const viewX = (e.clientX - rect.left) * scaleX;
      const viewY = (e.clientY - rect.top) * scaleY;
      const zoom = engine.getZoom?.() ?? 1;
      const pan = engine.getPan?.() ?? { x: 0, y: 0 };
      cx = (viewX - pan.x) / zoom;
      cy = (viewY - pan.y) / zoom;
    } else {
      [cx, cy] = engine.canvasCoord(e.clientX, e.clientY);
    }
    lastPointer.current = { x: cx, y: cy };

    // RAF throttle — only process once per animation frame
    if (!rafPending.current) {
      rafPending.current = true;
      requestAnimationFrame(processMove);
    }
  }, [engine, processMove]);

  const handlePointerUp = useCallback((e: PointerEvent) => {
    if (!engine) return;

    // Flush any pending RAF move so the final position is applied
    if (rafPending.current) {
      rafPending.current = false;
      processMove();
    }

    // Commit marquee selection
    if (marqueeMode.current) {
      engine.commitMarquee();
      marqueeMode.current = false;
      dragging.current = false;
      canvasRef.current?.releasePointerCapture(e.pointerId);
      return;
    }

    // End multi-drag
    if (multiDrag.current) {
      multiDrag.current = false;
      engine.clearSnapGuides();
      onModified?.();
      engine.endInteraction();
      dragging.current = false;
      canvasRef.current?.releasePointerCapture(e.pointerId);
      return;
    }

    if (dragging.current && activeObjectId.current) {
      engine.clearSnapGuides();
      onModified?.();
    }
    engine.endInteraction(); // D4: upgrade back to full-res
    dragging.current = false;
    activeHandle.current = null;
    activeObjectId.current = null;
    cachedRect.current = null; // Clear cached rect so next interaction uses fresh measurements
    canvasRef.current?.releasePointerCapture(e.pointerId);
  }, [engine, canvasRef, onModified]);

  // Attach / detach listeners
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !engine) return;

    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerup", handlePointerUp);
    canvas.addEventListener("pointercancel", handlePointerUp);

    // Prevent context menu on canvas
    const preventCtx = (e: Event) => e.preventDefault();
    canvas.addEventListener("contextmenu", preventCtx);

    // F16: Pinch-to-zoom + two-finger rotate (touch)
    let lastTouchDist = 0;
    let lastTouchAngle = 0;
    let twoFingerRotating = false;

    // Long-press detection for contextual actions
    let longPressTimer: ReturnType<typeof setTimeout> | null = null;
    let longPressTriggered = false;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        lastTouchDist = Math.hypot(dx, dy);
        lastTouchAngle = Math.atan2(dy, dx);
        // Check if a single object is selected → two-finger rotate it
        if (engine) {
          const selected = engine.getSelectedObjects();
          twoFingerRotating = selected.length === 1;
        }
      } else if (e.touches.length === 1 && engine) {
        // Start long-press timer (500ms)
        longPressTriggered = false;
        const touch = e.touches[0];
        const rect = canvas.getBoundingClientRect();
        const cx = touch.clientX - rect.left;
        const cy = touch.clientY - rect.top;
        longPressTimer = setTimeout(() => {
          longPressTriggered = true;
          // Dispatch custom long-press event with canvas coordinates
          canvas.dispatchEvent(new CustomEvent("dt-longpress", {
            detail: { clientX: touch.clientX, clientY: touch.clientY, canvasX: cx, canvasY: cy },
          }));
        }, 500);
      }
    };
    const handleTouchMove = (e: TouchEvent) => {
      // Cancel long-press if finger moves
      if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }

      if (e.touches.length === 2 && engine) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);

        // Pinch-to-zoom with smoothing (lerp toward target for fluid feel)
        if (lastTouchDist > 0) {
          const rawScale = dist / lastTouchDist;
          // Apply easing: dampen extreme jumps for smoother pinch
          const smoothedScale = 1 + (rawScale - 1) * 0.7;
          const currentZoom = engine.getZoom();
          const targetZoom = Math.max(0.5, Math.min(3, currentZoom * smoothedScale));
          // Lerp for extra smoothness
          const newZoom = currentZoom + (targetZoom - currentZoom) * 0.8;
          engine.setZoom(Math.max(0.5, Math.min(3, newZoom)));
        }
        lastTouchDist = dist;

        // Two-finger rotate: rotate selected object
        if (twoFingerRotating && lastTouchAngle !== 0) {
          const deltaAngle = angle - lastTouchAngle;
          const selected = engine.getSelectedObjects();
          if (selected.length === 1) {
            const obj = selected[0];
            const newRotation = (obj.rotation || 0) + (deltaAngle * 180) / Math.PI;
            engine.updateObject(obj.id, { rotation: newRotation });
          }
        }
        lastTouchAngle = angle;
      }
    };
    const handleTouchEnd = () => {
      lastTouchDist = 0;
      lastTouchAngle = 0;
      twoFingerRotating = false;
      if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
      if (longPressTriggered && onModified) onModified();
    };

    canvas.addEventListener("touchstart", handleTouchStart, { passive: false });
    canvas.addEventListener("touchmove", handleTouchMove, { passive: false });
    canvas.addEventListener("touchend", handleTouchEnd);

    return () => {
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerup", handlePointerUp);
      canvas.removeEventListener("pointercancel", handlePointerUp);
      canvas.removeEventListener("contextmenu", preventCtx);
      canvas.removeEventListener("touchstart", handleTouchStart);
      canvas.removeEventListener("touchmove", handleTouchMove);
      canvas.removeEventListener("touchend", handleTouchEnd);
    };
  }, [canvasRef, engine, handlePointerDown, handlePointerMove, handlePointerUp]);
}
