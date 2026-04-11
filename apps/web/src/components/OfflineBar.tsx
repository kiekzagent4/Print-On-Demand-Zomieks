import { useState, useEffect } from "react";

export function useOnlineStatus() {
  const [online, setOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  return online;
}

export function OfflineBar() {
  const online = useOnlineStatus();
  const [showRecovered, setShowRecovered] = useState(false);
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    if (!online) {
      setWasOffline(true);
      setShowRecovered(false);
    } else if (wasOffline) {
      setShowRecovered(true);
      const timer = setTimeout(() => { setShowRecovered(false); setWasOffline(false); }, 3000);
      return () => clearTimeout(timer);
    }
  }, [online, wasOffline]);

  if (online && !showRecovered) return null;

  return (
    <div style={{
      position: "fixed", top: 0, left: 0, right: 0, zIndex: 10000,
      padding: "8px 16px", textAlign: "center",
      fontSize: "0.82rem", fontWeight: 600,
      fontFamily: "'Inter', system-ui, sans-serif",
      background: online ? "#059669" : "#dc2626",
      color: "white",
      transition: "all 0.3s ease",
      animation: "offlineSlideDown 0.3s ease-out",
    }}>
      {online ? "Back online" : "You're offline \u2014 showing cached data"}
      <style>{`@keyframes offlineSlideDown { from { transform: translateY(-100%); } to { transform: translateY(0); } }`}</style>
    </div>
  );
}
