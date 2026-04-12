/* ------------------------------------------------------------------ *
 *  useAppearanceStack — React state owner for #26                     *
 *                                                                      *
 *  Wraps engine/appearanceStack pure ops with React state + emits an  *
 *  optional onChange so hosts can persist per-object stacks however   *
 *  they like (object property, design-tool state slice, IndexedDB).   *
 *                                                                      *
 *  All mutators are stable identity (useCallback) so consumers can    *
 *  pass them straight to memoised children without spurious renders.  *
 * ------------------------------------------------------------------ */

import { useCallback, useState } from "react";
import {
  addLayerToStack,
  createFillLayer,
  createStrokeLayer,
  duplicateLayerInStack,
  moveLayerByIndex,
  moveLayerInStack,
  removeLayerFromStack,
  toggleLayerVisibility,
  updateLayerInStack,
  type AppearanceStackLayer,
  type CreateFillLayerOptions,
  type CreateStrokeLayerOptions,
  type MoveDirection,
} from "../engine/appearanceStack";

export interface UseAppearanceStackOptions {
  /** Initial layers (e.g. loaded from the object's saved appearance). */
  initial?: AppearanceStackLayer[];
  /** Fired with the new stack after every successful mutation. */
  onChange?: (next: AppearanceStackLayer[]) => void;
}

export interface UseAppearanceStackApi {
  stack: AppearanceStackLayer[];
  addFill: (value: string, options?: CreateFillLayerOptions) => AppearanceStackLayer;
  addStroke: (value: string, width: number, options?: CreateStrokeLayerOptions) => AppearanceStackLayer;
  remove: (id: string) => void;
  move: (id: string, direction: MoveDirection) => void;
  /** Reorder by absolute indices (drag-and-drop). */
  moveByIndex: (fromIndex: number, toIndex: number) => void;
  duplicate: (id: string) => void;
  toggleVisible: (id: string) => void;
  update: (id: string, patch: Parameters<typeof updateLayerInStack>[2]) => void;
  /** Replace the whole stack (e.g. when the host swaps the selected object). */
  replace: (next: AppearanceStackLayer[]) => void;
  clear: () => void;
}

export function useAppearanceStack(
  options: UseAppearanceStackOptions = {},
): UseAppearanceStackApi {
  const { onChange } = options;
  const [stack, setStack] = useState<AppearanceStackLayer[]>(options.initial ?? []);

  /**
   * Apply a stack-update fn, only commit + emit when the new array is a
   * different reference (the pure ops short-circuit no-ops by returning
   * the original array, so this matches their contract).
   */
  const apply = useCallback(
    (mutate: (current: AppearanceStackLayer[]) => AppearanceStackLayer[]) => {
      setStack((current) => {
        const next = mutate(current);
        if (next === current) return current;
        onChange?.(next);
        return next;
      });
    },
    [onChange],
  );

  const addFill = useCallback<UseAppearanceStackApi["addFill"]>(
    (value, opts) => {
      const layer = createFillLayer(value, opts);
      apply((s) => addLayerToStack(s, layer));
      return layer;
    },
    [apply],
  );

  const addStroke = useCallback<UseAppearanceStackApi["addStroke"]>(
    (value, width, opts) => {
      const layer = createStrokeLayer(value, width, opts);
      apply((s) => addLayerToStack(s, layer));
      return layer;
    },
    [apply],
  );

  const remove = useCallback((id: string) => {
    apply((s) => removeLayerFromStack(s, id));
  }, [apply]);

  const move = useCallback((id: string, direction: MoveDirection) => {
    apply((s) => moveLayerInStack(s, id, direction));
  }, [apply]);

  const moveByIndex = useCallback((fromIndex: number, toIndex: number) => {
    apply((s) => moveLayerByIndex(s, fromIndex, toIndex));
  }, [apply]);

  const duplicate = useCallback((id: string) => {
    apply((s) => duplicateLayerInStack(s, id));
  }, [apply]);

  const toggleVisible = useCallback((id: string) => {
    apply((s) => toggleLayerVisibility(s, id));
  }, [apply]);

  const update = useCallback<UseAppearanceStackApi["update"]>((id, patch) => {
    apply((s) => updateLayerInStack(s, id, patch));
  }, [apply]);

  const replace = useCallback((next: AppearanceStackLayer[]) => {
    setStack(next);
    onChange?.(next);
  }, [onChange]);

  const clear = useCallback(() => {
    setStack((current) => {
      if (current.length === 0) return current;
      onChange?.([]);
      return [];
    });
  }, [onChange]);

  return { stack, addFill, addStroke, remove, move, moveByIndex, duplicate, toggleVisible, update, replace, clear };
}
