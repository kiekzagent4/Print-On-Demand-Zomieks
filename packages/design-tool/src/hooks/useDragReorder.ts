/* ------------------------------------------------------------------ *
 *  useDragReorder — shared HTML5 drag-and-drop reorder for any list   *
 *                                                                      *
 *  Both AppearanceStackPanel and ArtboardsPanel had ↑/↓ button reorder *
 *  in the original ship; this hook adds drag-and-drop on top without  *
 *  duplicating the lifecycle logic across both panels.                *
 *                                                                      *
 *  Usage:                                                              *
 *    const drag = useDragReorder({ count: items.length, onMove });    *
 *    items.map((item, idx) => (                                       *
 *      <li                                                             *
 *        key={item.id}                                                 *
 *        draggable                                                     *
 *        onDragStart={drag.onDragStart(idx)}                          *
 *        onDragOver={drag.onDragOver(idx)}                            *
 *        onDrop={drag.onDrop(idx)}                                    *
 *        onDragEnd={drag.onDragEnd}                                   *
 *        style={{ opacity: drag.draggingIndex === idx ? 0.4 : 1 }}    *
 *      />                                                              *
 *    ))                                                                *
 * ------------------------------------------------------------------ */

import { useCallback, useState, type DragEvent } from "react";

export interface UseDragReorderOptions {
  /** Total item count in the list (used to validate target indices). */
  count: number;
  /**
   * Commit callback. Called once per drop with the source + target
   * indices (only when they differ).
   */
  onMove: (fromIndex: number, toIndex: number) => void;
}

export interface DragReorderApi {
  /** Index currently being dragged (-1 when none). */
  draggingIndex: number;
  /** Index currently hovered as a drop target (-1 when none). */
  overIndex: number;
  /** Curry: build the per-row dragstart handler. */
  onDragStart: (idx: number) => (e: DragEvent<HTMLElement>) => void;
  /** Curry: build the per-row dragover handler. Calls preventDefault for you. */
  onDragOver: (idx: number) => (e: DragEvent<HTMLElement>) => void;
  /** Curry: build the per-row drop handler. Fires onMove(from, to). */
  onDrop: (idx: number) => (e: DragEvent<HTMLElement>) => void;
  /** Generic dragend handler — clears highlight state. */
  onDragEnd: () => void;
}

export function useDragReorder(options: UseDragReorderOptions): DragReorderApi {
  const { count, onMove } = options;
  const [draggingIndex, setDraggingIndex] = useState(-1);
  const [overIndex, setOverIndex] = useState(-1);

  const onDragStart = useCallback((idx: number) => (e: DragEvent<HTMLElement>) => {
    setDraggingIndex(idx);
    e.dataTransfer.effectAllowed = "move";
    // Firefox refuses to start a drag without dataTransfer.setData.
    e.dataTransfer.setData("text/plain", String(idx));
  }, []);

  const onDragOver = useCallback((idx: number) => (e: DragEvent<HTMLElement>) => {
    if (idx < 0 || idx >= count) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setOverIndex((cur) => (cur === idx ? cur : idx));
  }, [count]);

  const onDrop = useCallback((idx: number) => (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    const from = draggingIndex;
    setDraggingIndex(-1);
    setOverIndex(-1);
    if (from < 0 || from === idx || idx < 0 || idx >= count) return;
    onMove(from, idx);
  }, [draggingIndex, count, onMove]);

  const onDragEnd = useCallback(() => {
    setDraggingIndex(-1);
    setOverIndex(-1);
  }, []);

  return { draggingIndex, overIndex, onDragStart, onDragOver, onDrop, onDragEnd };
}
