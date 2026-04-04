/**
 * EditableValue — double-click-to-edit wrapper for sandbox demo mode.
 * Only activates when the logged-in user has `isSandbox: true`.
 * Real sellers see static values with no edit capability.
 */
import { useState, useEffect, useRef, useCallback } from "react";
import { API_BASE, authFetch } from "../lib/api";

function isSandboxUser(): boolean {
  try {
    const u = JSON.parse(localStorage.getItem("zomieks_auth") || "{}");
    return u.isSandbox === true;
  } catch { return false; }
}

type Props = {
  /** The display value (formatted string like "R18,650" or "47") */
  children: React.ReactNode;
  /** Section in sandbox_overrides: "analytics" or "finances" */
  section: "analytics" | "finances";
  /** Key in the JSON object (e.g. "totalRevenue", "availableBalance") */
  field: string;
  /** Current raw numeric value (for the edit input) */
  value: number;
  /** Called after successful save with the new value */
  onSaved?: (newValue: number) => void;
};

export function EditableValue({ children, section, field, value, onSaved }: Props) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(String(value));
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const sandbox = isSandboxUser();

  useEffect(() => { setText(String(value)); }, [value]);
  useEffect(() => { if (editing && inputRef.current) inputRef.current.select(); }, [editing]);

  const save = useCallback(async () => {
    const num = parseFloat(text.replace(",", "."));
    if (isNaN(num)) { setEditing(false); return; }
    setSaving(true);
    try {
      await authFetch(`${API_BASE}/seller/sandbox-override`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section, key: field, value: num }),
      });
      onSaved?.(num);
    } catch { /* ignore */ }
    setSaving(false);
    setEditing(false);
  }, [text, section, field, onSaved]);

  if (!sandbox) return <>{children}</>;

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        value={text}
        onChange={(e) => setText(e.target.value.replace(",", "."))}
        onBlur={save}
        onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }}
        disabled={saving}
        style={{
          background: "#fef3c7", border: "2px solid #f59e0b", borderRadius: 6,
          padding: "2px 6px", fontSize: "inherit", fontWeight: "inherit",
          color: "#92400e", width: "100%", maxWidth: 120, textAlign: "center",
          outline: "none",
        }}
      />
    );
  }

  return (
    <span
      onDoubleClick={() => setEditing(true)}
      title="Double-click to edit (sandbox mode)"
      style={{ cursor: "pointer", borderBottom: "1px dashed rgba(245,158,11,0.4)" }}
    >
      {children}
    </span>
  );
}
