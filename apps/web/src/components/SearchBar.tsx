import { useState, useEffect, useRef } from "react";

interface SearchBarProps {
  onSearch: (query: string) => void;
  placeholder?: string;
  debounceMs?: number;
  style?: React.CSSProperties;
}

export function SearchBar({ onSearch, placeholder = "Search products...", debounceMs = 300, style }: SearchBarProps) {
  const [value, setValue] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      onSearch(value.trim());
    }, debounceMs);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [value, debounceMs, onSearch]);

  return (
    <div style={{ position: "relative", ...style }}>
      <svg
        width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9ca3af"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}
      >
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.35-4.35" />
      </svg>
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        aria-label="Search products"
        style={{
          width: "100%",
          padding: "0.65rem 0.75rem 0.65rem 2.5rem",
          borderRadius: "var(--radius-md, 8px)",
          border: "1px solid rgba(0,0,0,0.1)",
          background: "white",
          fontSize: "0.88rem",
          outline: "none",
          transition: "border-color 0.2s",
        }}
        onFocus={(e) => { e.currentTarget.style.borderColor = "var(--color-primary, #7b2cbf)"; }}
        onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.1)"; }}
      />
      {value && (
        <button
          type="button"
          onClick={() => { setValue(""); onSearch(""); }}
          style={{
            position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)",
            background: "none", border: "none", color: "#9ca3af", cursor: "pointer",
            fontSize: "1rem", lineHeight: 1, padding: 4,
          }}
          aria-label="Clear search"
        >
          &times;
        </button>
      )}
    </div>
  );
}
