/**
 * ClaudeSelector — Dev-only live-preview element inspector.
 *
 * Toggle with Ctrl+Shift+C.  While active:
 *   • Hovering an element draws a blue highlight box with the component name.
 *   • Clicking captures full component context (name, file, line, props,
 *     ancestor chain) and POSTs it to the Vite dev-server middleware which
 *     writes .claude-selection.json to the repo root.
 *
 * Claude reads that file to know exactly what you're pointing at.
 */

import { useEffect, useRef, useState, useCallback } from "react";

// ─── types ────────────────────────────────────────────────────────────────────

interface DebugSource {
  fileName: string;
  lineNumber: number;
  columnNumber?: number;
}

interface ComponentInfo {
  name: string;
  file: string | null;
  line: number | null;
  props: Record<string, unknown>;
  ancestry: string[]; // nearest → furthest component names
}

interface SelectionPayload {
  timestamp: string;
  element: {
    tagName: string;
    id: string;
    className: string;
    textContent: string;
    rect: { x: number; y: number; width: number; height: number };
  };
  component: ComponentInfo | null;
}

interface HighlightState {
  rect: DOMRect;
  label: string;
}

// ─── React fibre helpers ───────────────────────────────────────────────────────

function getFiber(el: Element): unknown {
  const key = Object.keys(el).find((k) => k.startsWith("__reactFiber"));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return key ? (el as any)[key] : null;
}

function sanitizeProps(props: unknown): Record<string, unknown> {
  if (!props || typeof props !== "object") return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props as Record<string, unknown>)) {
    if (k === "children") continue;
    if (typeof v === "function") out[k] = "[function]";
    else if (v !== null && typeof v === "object") out[k] = "[object]";
    else out[k] = v;
  }
  return out;
}

function extractComponentInfo(el: Element): ComponentInfo | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fiber: any = getFiber(el);
  if (!fiber) return null;

  let primary: ComponentInfo | null = null;
  const ancestry: string[] = [];

  while (fiber) {
    if (typeof fiber.type === "function") {
      const name: string =
        fiber.type.displayName || fiber.type.name || "Anonymous";
      const src: DebugSource | undefined = fiber._debugSource;

      if (!primary) {
        primary = {
          name,
          file: src?.fileName ?? null,
          line: src?.lineNumber ?? null,
          props: sanitizeProps(fiber.memoizedProps),
          ancestry: [],
        };
      }
      ancestry.unshift(name);
    }
    fiber = fiber.return;
  }

  if (primary) {
    primary.ancestry = ancestry.slice(0, 8);
  }
  return primary;
}

// ─── Component ─────────────────────────────────────────────────────────────────

export function ClaudeSelector() {
  const [active, setActive] = useState(false);
  const [highlight, setHighlight] = useState<HighlightState | null>(null);
  const [lastSelection, setLastSelection] = useState<SelectionPayload | null>(null);
  const [status, setStatus] = useState<"idle" | "sent" | "error">("idle");
  const overlayRef = useRef<HTMLDivElement>(null);

  // ── keyboard toggle ──────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key === "C") {
        e.preventDefault();
        setActive((v) => !v);
        setHighlight(null);
        setStatus("idle");
      }
      if (e.key === "Escape") {
        setActive(false);
        setHighlight(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ── hover: draw bounding box ─────────────────────────────────────────────
  const onMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!active) return;
      // Temporarily hide overlay so elementFromPoint sees the real element
      if (overlayRef.current) overlayRef.current.style.display = "none";
      const el = document.elementFromPoint(e.clientX, e.clientY) as Element | null;
      if (overlayRef.current) overlayRef.current.style.display = "";

      if (!el) { setHighlight(null); return; }

      const info = extractComponentInfo(el);
      const label = info?.name ?? el.tagName.toLowerCase();
      setHighlight({ rect: el.getBoundingClientRect(), label });
    },
    [active],
  );

  // ── click: capture & send ────────────────────────────────────────────────
  const onClick = useCallback(
    (e: MouseEvent) => {
      if (!active) return;
      e.preventDefault();
      e.stopPropagation();

      if (overlayRef.current) overlayRef.current.style.display = "none";
      const el = document.elementFromPoint(e.clientX, e.clientY) as Element | null;
      if (overlayRef.current) overlayRef.current.style.display = "";
      if (!el) return;

      const info = extractComponentInfo(el);
      const rect = el.getBoundingClientRect();

      const payload: SelectionPayload = {
        timestamp: new Date().toISOString(),
        element: {
          tagName: el.tagName.toLowerCase(),
          id: el.id,
          className: typeof el.className === "string" ? el.className : "",
          textContent: (el.textContent ?? "").trim().slice(0, 200),
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        },
        component: info,
      };

      setLastSelection(payload);

      fetch("/__claude__/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then((r) => { setStatus(r.ok ? "sent" : "error"); })
        .catch(() => setStatus("error"));
    },
    [active],
  );

  useEffect(() => {
    if (!active) return;
    document.addEventListener("mousemove", onMouseMove, true);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("mousemove", onMouseMove, true);
      document.removeEventListener("click", onClick, true);
    };
  }, [active, onMouseMove, onClick]);

  // Reset sent status after 2 s
  useEffect(() => {
    if (status !== "sent") return;
    const t = setTimeout(() => setStatus("idle"), 2000);
    return () => clearTimeout(t);
  }, [status]);

  // ── render ───────────────────────────────────────────────────────────────
  return (
    <div ref={overlayRef} style={{ position: "fixed", inset: 0, zIndex: 2147483647, pointerEvents: "none" }}>
      {/* Hover highlight box */}
      {active && highlight && (
        <div
          style={{
            position: "fixed",
            top: highlight.rect.top,
            left: highlight.rect.left,
            width: highlight.rect.width,
            height: highlight.rect.height,
            outline: "2px solid #3b82f6",
            background: "rgba(59,130,246,0.08)",
            pointerEvents: "none",
            transition: "all 80ms ease",
          }}
        >
          <span
            style={{
              position: "absolute",
              top: -22,
              left: 0,
              background: "#3b82f6",
              color: "#fff",
              fontSize: 11,
              fontFamily: "monospace",
              fontWeight: 700,
              padding: "2px 6px",
              borderRadius: "4px 4px 0 0",
              whiteSpace: "nowrap",
              pointerEvents: "none",
            }}
          >
            {highlight.label}
          </span>
        </div>
      )}

      {/* Status badge — always visible in dev */}
      <div
        style={{
          position: "fixed",
          bottom: 16,
          right: 16,
          background: active ? "#3b82f6" : "rgba(0,0,0,0.6)",
          color: "#fff",
          fontFamily: "monospace",
          fontSize: 12,
          fontWeight: 600,
          padding: "6px 12px",
          borderRadius: 8,
          boxShadow: "0 2px 12px rgba(0,0,0,0.3)",
          pointerEvents: "none",
          userSelect: "none",
          letterSpacing: "0.02em",
        }}
      >
        {active
          ? status === "sent"
            ? "Saved to .claude-selection.json"
            : status === "error"
            ? "Error saving selection"
            : "Click to select  •  Esc to exit"
          : "Ctrl+Shift+C  Claude Inspector"}
      </div>

      {/* Last selection panel */}
      {active && lastSelection?.component && (
        <div
          style={{
            position: "fixed",
            bottom: 52,
            right: 16,
            background: "rgba(15,15,25,0.92)",
            color: "#e2e8f0",
            fontFamily: "monospace",
            fontSize: 11,
            padding: "10px 14px",
            borderRadius: 8,
            maxWidth: 340,
            boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
            lineHeight: 1.5,
            pointerEvents: "none",
          }}
        >
          <div style={{ color: "#60a5fa", fontWeight: 700, marginBottom: 4 }}>
            &lt;{lastSelection.component.name}&gt;
          </div>
          {lastSelection.component.file && (
            <div style={{ color: "#94a3b8", fontSize: 10, marginBottom: 6 }}>
              {lastSelection.component.file.replace(/^.*\/src\//, "src/")}
              {lastSelection.component.line ? `:${lastSelection.component.line}` : ""}
            </div>
          )}
          {lastSelection.component.ancestry.length > 1 && (
            <div style={{ color: "#64748b", fontSize: 10 }}>
              {lastSelection.component.ancestry.slice(0, -1).join(" › ")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
