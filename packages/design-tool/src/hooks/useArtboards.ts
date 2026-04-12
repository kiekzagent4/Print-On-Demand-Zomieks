/* ------------------------------------------------------------------ *
 *  useArtboards — multi-page artboard state owner (#19)                *
 *                                                                      *
 *  Pairs engine/artboards pure ops with React state + active-artboard *
 *  tracking. Hosts treat the active artboard as "the one currently in *
 *  the editor"; switching artboards is the design-tool equivalent of  *
 *  flipping a Photoshop document tab.                                 *
 *                                                                      *
 *  All mutators have stable identity (useCallback) and only fire      *
 *  onChange when the array actually changed (mirrors the pure ops'    *
 *  ref-equal short-circuit).                                          *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useState } from "react";
import {
  addArtboard,
  createArtboard,
  createArtboardFromTemplate,
  duplicateArtboard,
  exportArtboardsToPdf,
  moveArtboard,
  moveArtboardByIndex,
  removeArtboard,
  renameArtboard,
  resizeArtboard,
  setArtboardThumbnail,
  type Artboard,
  type ArtboardTemplate,
  type ExportArtboardsOptions,
  type MoveDirection,
} from "../engine/artboards";

export interface UseArtboardsOptions {
  /** Initial artboard list. Defaults to a single 1200×1500 "Front" artboard. */
  initial?: Artboard[];
  /** Initial active artboard id. Defaults to initial[0]. */
  initialActiveId?: string | null;
  /** Fired with the new array after every successful mutation. */
  onChange?: (next: Artboard[]) => void;
  /** Fired when the active artboard id changes. */
  onActiveChange?: (nextId: string | null) => void;
}

export interface UseArtboardsApi {
  artboards: Artboard[];
  activeId: string | null;
  active: Artboard | null;
  /** Append a fresh artboard built from name + dimensions. Returns the new artboard. */
  add: (name: string, width: number, height: number) => Artboard;
  /** Append from one of the curated templates. */
  addFromTemplate: (template: ArtboardTemplate) => Artboard;
  /** Remove by id. Active selection follows: drops to the neighbour, or null when last. */
  remove: (id: string) => void;
  /** Inline-rename. Empty / unchanged names are no-ops. */
  rename: (id: string, nextName: string) => void;
  /** Resize the artboard's bounding box (clamped to >= 1). */
  resize: (id: string, width: number, height: number) => void;
  /** Update the thumbnail (data URL or object URL). */
  setThumbnail: (id: string, thumbnail: string | undefined) => void;
  /** Reorder by direction. */
  move: (id: string, direction: MoveDirection) => void;
  /** Reorder by absolute indices (drag-and-drop). */
  moveByIndex: (fromIndex: number, toIndex: number) => void;
  /** Duplicate (inserted directly after the source, name "X copy" / "X copy 2"). */
  duplicate: (id: string) => void;
  /** Switch the active artboard. Pass null to clear. */
  setActive: (id: string | null) => void;
  /** Replace the entire array (e.g. when the host swaps the design). */
  replace: (next: Artboard[], activeId?: string | null) => void;
  /**
   * Render every artboard via the host callback and bundle into a multi-page
   * PDF. Resolves with the blob; the host decides on download / upload UX.
   */
  exportPdf: (
    renderArtboardToBlob: (artboard: Artboard, index: number) => Promise<Blob>,
    options?: ExportArtboardsOptions,
  ) => Promise<Blob>;
}

const DEFAULT_INITIAL = (): Artboard[] => [createArtboard("Front", 1200, 1500)];

export function useArtboards(options: UseArtboardsOptions = {}): UseArtboardsApi {
  const { onChange, onActiveChange } = options;

  const [artboards, setArtboards] = useState<Artboard[]>(
    options.initial ?? DEFAULT_INITIAL(),
  );
  const [activeId, setActiveIdState] = useState<string | null>(() => {
    if (options.initialActiveId !== undefined) return options.initialActiveId;
    const init = options.initial ?? DEFAULT_INITIAL();
    return init[0]?.id ?? null;
  });

  const apply = useCallback(
    (mutate: (cur: Artboard[]) => Artboard[]) => {
      setArtboards((cur) => {
        const next = mutate(cur);
        if (next === cur) return cur;
        onChange?.(next);
        return next;
      });
    },
    [onChange],
  );

  // Keep activeId in sync when the underlying array changes — if the active
  // artboard was removed, drop to the neighbour at the same index (or the
  // new last) or null. Runs after every artboards change.
  useEffect(() => {
    if (activeId === null) return;
    if (artboards.some((a) => a.id === activeId)) return;
    const next = artboards[0]?.id ?? null;
    setActiveIdState(next);
    onActiveChange?.(next);
  }, [artboards, activeId, onActiveChange]);

  const setActive = useCallback((id: string | null) => {
    setActiveIdState((cur) => {
      if (cur === id) return cur;
      onActiveChange?.(id);
      return id;
    });
  }, [onActiveChange]);

  const add = useCallback((name: string, width: number, height: number) => {
    const artboard = createArtboard(name, width, height);
    apply((cur) => addArtboard(cur, artboard));
    setActive(artboard.id);
    return artboard;
  }, [apply, setActive]);

  const addFromTemplate = useCallback((template: ArtboardTemplate) => {
    const artboard = createArtboardFromTemplate(template);
    apply((cur) => addArtboard(cur, artboard));
    setActive(artboard.id);
    return artboard;
  }, [apply, setActive]);

  const remove = useCallback((id: string) => {
    apply((cur) => removeArtboard(cur, id));
  }, [apply]);

  const rename = useCallback((id: string, nextName: string) => {
    apply((cur) => renameArtboard(cur, id, nextName));
  }, [apply]);

  const resize = useCallback((id: string, width: number, height: number) => {
    apply((cur) => resizeArtboard(cur, id, width, height));
  }, [apply]);

  const setThumbnail = useCallback((id: string, thumbnail: string | undefined) => {
    apply((cur) => setArtboardThumbnail(cur, id, thumbnail));
  }, [apply]);

  const move = useCallback((id: string, direction: MoveDirection) => {
    apply((cur) => moveArtboard(cur, id, direction));
  }, [apply]);

  const moveByIndex = useCallback((fromIndex: number, toIndex: number) => {
    apply((cur) => moveArtboardByIndex(cur, fromIndex, toIndex));
  }, [apply]);

  const duplicate = useCallback((id: string) => {
    apply((cur) => duplicateArtboard(cur, id));
  }, [apply]);

  const replace = useCallback((next: Artboard[], nextActiveId?: string | null) => {
    setArtboards(next);
    onChange?.(next);
    const targetActive = nextActiveId !== undefined
      ? nextActiveId
      : next[0]?.id ?? null;
    setActiveIdState((cur) => {
      if (cur === targetActive) return cur;
      onActiveChange?.(targetActive);
      return targetActive;
    });
  }, [onChange, onActiveChange]);

  const exportPdf = useCallback(
    (
      renderArtboardToBlob: (artboard: Artboard, index: number) => Promise<Blob>,
      pdfOptions?: ExportArtboardsOptions,
    ) => exportArtboardsToPdf(artboards, renderArtboardToBlob, pdfOptions),
    [artboards],
  );

  const active = activeId ? artboards.find((a) => a.id === activeId) ?? null : null;

  return {
    artboards,
    activeId,
    active,
    add,
    addFromTemplate,
    remove,
    rename,
    resize,
    setThumbnail,
    move,
    moveByIndex,
    duplicate,
    setActive,
    replace,
    exportPdf,
  };
}
