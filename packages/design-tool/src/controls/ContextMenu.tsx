/* ------------------------------------------------------------------ *
 *  #16: ContextMenu — right-click context menu for design canvas       *
 * ------------------------------------------------------------------ */

import { useEffect, useRef } from "react";

export type ContextMenuAction =
  | "cut" | "copy" | "paste" | "duplicate" | "delete"
  | "group" | "ungroup"
  | "bringToFront" | "sendToBack"
  | "lock" | "unlock"
  | "flipH" | "flipV"
  | "clipToShape" | "releaseClip"
  | "boolUnion" | "boolSubtract" | "boolIntersect"
  | "textToPath"
  | "convertToCurves" | "stepRepeat" | "zoomFit" | "zoomFitSelection";

type ContextMenuProps = {
  x: number;
  y: number;
  visible: boolean;
  hasSelection: boolean;
  isLocked?: boolean;
  canGroup?: boolean;
  canUngroup?: boolean;
  hasClipboard?: boolean;
  isImage?: boolean;
  isText?: boolean;
  isShape?: boolean;
  hasClipMask?: boolean;
  hasShapesAvailable?: boolean;
  hasTwoShapesSelected?: boolean;
  onAction: (action: ContextMenuAction) => void;
  onClose: () => void;
};

type MenuItem = {
  action: ContextMenuAction;
  label: string;
  icon: string;
  show?: boolean;
  danger?: boolean;
};

const DIVIDER = "divider";

export function ContextMenu({
  x,
  y,
  visible,
  hasSelection,
  isLocked = false,
  canGroup = false,
  canUngroup = false,
  hasClipboard = false,
  isImage = false,
  hasClipMask = false,
  hasShapesAvailable = false,
  isText = false,
  isShape = false,
  hasTwoShapesSelected = false,
  onAction,
  onClose,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  // Click outside or ESC dismisses
  useEffect(() => {
    if (!visible) return;

    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    document.addEventListener("mousedown", handleClick, true);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick, true);
      document.removeEventListener("keydown", handleKey);
    };
  }, [visible, onClose]);

  if (!visible) return null;

  const items: (MenuItem | typeof DIVIDER)[] = [
    { action: "cut", label: "Cut", icon: "✂", show: hasSelection },
    { action: "copy", label: "Copy", icon: "📋", show: hasSelection },
    { action: "paste", label: "Paste", icon: "📄", show: hasClipboard },
    { action: "duplicate", label: "Duplicate", icon: "⧉", show: hasSelection },
    { action: "delete", label: "Delete", icon: "🗑", show: hasSelection, danger: true },
    DIVIDER,
    { action: "group", label: "Group", icon: "▦", show: canGroup },
    { action: "ungroup", label: "Ungroup", icon: "▤", show: canUngroup },
    DIVIDER,
    { action: "bringToFront", label: "Bring to Front", icon: "↑", show: hasSelection },
    { action: "sendToBack", label: "Send to Back", icon: "↓", show: hasSelection },
    DIVIDER,
    { action: isLocked ? "unlock" : "lock", label: isLocked ? "Unlock" : "Lock", icon: isLocked ? "🔓" : "🔒", show: hasSelection },
    { action: "flipH", label: "Flip Horizontal", icon: "↔", show: hasSelection },
    { action: "flipV", label: "Flip Vertical", icon: "↕", show: hasSelection },
    DIVIDER,
    { action: "clipToShape", label: "Clip to Shape", icon: "✂", show: isImage && !hasClipMask && hasShapesAvailable },
    { action: "releaseClip", label: "Release Clip Mask", icon: "⊡", show: isImage && hasClipMask },
    DIVIDER,
    { action: "boolUnion", label: "Union Shapes", icon: "⊎", show: hasTwoShapesSelected },
    { action: "boolSubtract", label: "Subtract Shapes", icon: "⊖", show: hasTwoShapesSelected },
    { action: "boolIntersect", label: "Intersect Shapes", icon: "⊓", show: hasTwoShapesSelected },
    DIVIDER,
    { action: "textToPath", label: "Convert to Image", icon: "⚯", show: isText },
    { action: "convertToCurves", label: "Convert to Curves", icon: "◯", show: isShape },
    DIVIDER,
    { action: "stepRepeat", label: "Step and Repeat…", icon: "⫍", show: hasSelection },
    { action: "zoomFit", label: "Zoom to Fit All", icon: "⛶", show: true },
    { action: "zoomFitSelection", label: "Zoom to Selection", icon: "⊟", show: hasSelection },
  ];

  // Filter out hidden items and consecutive/leading/trailing dividers
  const filtered: (MenuItem | typeof DIVIDER)[] = [];
  for (const item of items) {
    if (item === DIVIDER) {
      if (filtered.length > 0 && filtered[filtered.length - 1] !== DIVIDER) {
        filtered.push(DIVIDER);
      }
    } else if (item.show !== false) {
      filtered.push(item);
    }
  }
  // Remove trailing divider
  if (filtered.length > 0 && filtered[filtered.length - 1] === DIVIDER) {
    filtered.pop();
  }

  // Clamp menu position to stay within viewport
  const menuWidth = 180;
  const menuHeight = filtered.length * 32;
  const clampedX = Math.min(x, window.innerWidth - menuWidth - 8);
  const clampedY = Math.min(y, window.innerHeight - menuHeight - 8);

  return (
    <div
      ref={menuRef}
      style={{
        position: "fixed",
        top: clampedY,
        left: clampedX,
        zIndex: 9999,
        minWidth: menuWidth,
        background: "rgba(255,255,255,0.97)",
        backdropFilter: "blur(20px)",
        borderRadius: 10,
        border: "1px solid rgba(0,0,0,0.08)",
        boxShadow: "0 8px 32px rgba(0,0,0,0.15), 0 2px 8px rgba(0,0,0,0.08)",
        padding: "4px 0",
        overflow: "hidden",
      }}
    >
      {filtered.map((item, i) => {
        if (item === DIVIDER) {
          return (
            <div
              key={`div-${i}`}
              style={{
                height: 1,
                background: "rgba(0,0,0,0.06)",
                margin: "4px 8px",
              }}
            />
          );
        }
        return (
          <button
            key={item.action}
            type="button"
            onClick={() => {
              onAction(item.action);
              onClose();
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              width: "100%",
              padding: "6px 14px",
              border: "none",
              background: "transparent",
              cursor: "pointer",
              fontSize: "0.78rem",
              fontWeight: 500,
              color: item.danger ? "#ef4444" : "#374151",
              textAlign: "left",
              transition: "background 0.1s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(124,58,237,0.06)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
            }}
          >
            <span style={{ width: 18, textAlign: "center", fontSize: "0.85rem" }}>{item.icon}</span>
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
