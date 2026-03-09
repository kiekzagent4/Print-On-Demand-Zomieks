import { useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";

type ShortcutHandler = () => void;
type Shortcut = {
  key: string;
  label: string;
  category: string;
  handler: ShortcutHandler;
};

export function useKeyboardShortcuts(onShowHelp: () => void) {
  const navigate = useNavigate();
  const pendingPrefix = useRef<string | null>(null);
  const prefixTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const shortcuts: Shortcut[] = [
    { key: "?", label: "Show keyboard shortcuts", category: "General", handler: onShowHelp },
    { key: "/", label: "Focus search", category: "General", handler: () => {
      const searchInput = document.querySelector<HTMLInputElement>('input[type="search"], input[placeholder*="Search"], input[placeholder*="search"]');
      searchInput?.focus();
    }},
    { key: "g d", label: "Go to Dashboard", category: "Navigation", handler: () => navigate("/dashboard") },
    { key: "g p", label: "Go to Products", category: "Navigation", handler: () => navigate("/dashboard/products") },
    { key: "g o", label: "Go to Orders", category: "Navigation", handler: () => navigate("/dashboard/orders") },
    { key: "g s", label: "Go to Storefront", category: "Navigation", handler: () => navigate("/dashboard/storefront") },
    { key: "g a", label: "Go to Analytics", category: "Navigation", handler: () => navigate("/dashboard/analytics") },
    { key: "g f", label: "Go to Finances", category: "Navigation", handler: () => navigate("/dashboard/finances") },
    { key: "n", label: "New Design", category: "Actions", handler: () => navigate("/dashboard/products/design") },
  ];

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    // Don't trigger shortcuts when typing in inputs
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement).isContentEditable) {
      return;
    }

    const key = e.key.toLowerCase();

    // Handle prefix sequences (e.g., "g" then "d")
    if (pendingPrefix.current) {
      const combo = `${pendingPrefix.current} ${key}`;
      const match = shortcuts.find((s) => s.key === combo);
      if (match) {
        e.preventDefault();
        match.handler();
      }
      pendingPrefix.current = null;
      if (prefixTimer.current) clearTimeout(prefixTimer.current);
      return;
    }

    // Check for prefix keys
    if (key === "g") {
      pendingPrefix.current = "g";
      prefixTimer.current = setTimeout(() => { pendingPrefix.current = null; }, 800);
      return;
    }

    // Single key shortcuts
    const match = shortcuts.find((s) => s.key === key && !s.key.includes(" "));
    if (match) {
      e.preventDefault();
      match.handler();
    }
  }, [navigate, onShowHelp]);

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  return shortcuts;
}
