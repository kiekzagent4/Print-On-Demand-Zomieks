import { useState, useEffect, useRef } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallPrompt() {
  const [show, setShow] = useState(false);
  const deferredPrompt = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    // Track visit count
    try {
      const visits = Number(localStorage.getItem("zom_visits") || "0") + 1;
      localStorage.setItem("zom_visits", String(visits));

      // Don't show if dismissed recently (30 days)
      const dismissedAt = localStorage.getItem("zom_install_dismissed");
      if (dismissedAt && Date.now() - Number(dismissedAt) < 30 * 24 * 60 * 60 * 1000) return;

      // Don't show if already installed
      if (window.matchMedia("(display-mode: standalone)").matches) return;

      // Show after 2nd visit
      if (visits < 2) return;

      const handler = (e: Event) => {
        e.preventDefault();
        deferredPrompt.current = e as BeforeInstallPromptEvent;
        setShow(true);
      };

      window.addEventListener("beforeinstallprompt", handler);
      return () => window.removeEventListener("beforeinstallprompt", handler);
    } catch { /* localStorage unavailable */ }
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt.current) return;
    await deferredPrompt.current.prompt();
    const { outcome } = await deferredPrompt.current.userChoice;
    if (outcome === "accepted") {
      setShow(false);
    }
    deferredPrompt.current = null;
  };

  const handleDismiss = () => {
    setShow(false);
    try { localStorage.setItem("zom_install_dismissed", String(Date.now())); } catch {}
  };

  if (!show) return null;

  return (
    <div style={{
      position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)",
      zIndex: 9999, display: "flex", alignItems: "center", gap: 12,
      padding: "12px 20px", borderRadius: 16,
      background: "linear-gradient(135deg, #1e1b4b, #312e81)",
      color: "white", boxShadow: "0 8px 32px rgba(0,0,0,0.3)",
      fontFamily: "'Inter', system-ui, sans-serif",
      maxWidth: "calc(100vw - 32px)", width: 400,
      animation: "slideUp 0.4s ease-out",
    }}>
      <div style={{ width: 36, height: 36, borderRadius: 8, background: "linear-gradient(135deg, #7c3aed, #c084fc)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 16, flexShrink: 0 }}>Z</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>Install Zomieks</div>
        <div style={{ fontSize: "0.75rem", color: "#c4b5fd", marginTop: 2 }}>Add to home screen for the full experience</div>
      </div>
      <button onClick={handleInstall} style={{
        padding: "8px 16px", borderRadius: 10, border: "none",
        background: "#7c3aed", color: "white", fontWeight: 700,
        fontSize: "0.82rem", cursor: "pointer", whiteSpace: "nowrap",
      }}>Install</button>
      <button onClick={handleDismiss} style={{
        background: "none", border: "none", color: "#94a3b8",
        cursor: "pointer", fontSize: "1.2rem", padding: 4, lineHeight: 1,
      }}>&times;</button>
      <style>{`@keyframes slideUp { from { transform: translateX(-50%) translateY(100px); opacity: 0; } to { transform: translateX(-50%) translateY(0); opacity: 1; } }`}</style>
    </div>
  );
}
