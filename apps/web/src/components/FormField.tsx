import { type ReactNode } from "react";

interface FormFieldProps {
  label: string;
  htmlFor: string;
  error?: string;
  children: ReactNode;
}

export function FormField({ label, htmlFor, error, children }: FormFieldProps) {
  return (
    <div style={{ marginBottom: "var(--space-4, 1rem)" }}>
      <label htmlFor={htmlFor} style={{
        display: "block", fontSize: "0.85rem", fontWeight: 600,
        color: error ? "var(--color-danger, #ef4444)" : "var(--color-text-secondary, #3b434c)",
        marginBottom: "var(--space-1, 0.25rem)",
      }}>
        {label}
      </label>
      {children}
      {error && (
        <div style={{
          display: "flex", alignItems: "center", gap: 4,
          marginTop: 4, fontSize: "0.78rem", color: "var(--color-danger, #ef4444)",
          fontWeight: 500,
        }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          {error}
        </div>
      )}
    </div>
  );
}
