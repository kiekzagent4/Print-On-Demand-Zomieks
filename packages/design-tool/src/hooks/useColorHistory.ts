/* ------------------------------------------------------------------ *
 *  useColorHistory — persist recent color swatches in localStorage     *
 * ------------------------------------------------------------------ */

import { useState, useCallback } from "react";

const STORAGE_KEY = "zomieks_color_history";
const MAX_COLORS = 20;

export function useColorHistory() {
  const [colors, setColors] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    } catch {
      return [];
    }
  });

  const addColor = useCallback((color: string) => {
    setColors((prev) => {
      const next = [color, ...prev.filter((c) => c !== color)].slice(0, MAX_COLORS);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  return { colors, addColor };
}
