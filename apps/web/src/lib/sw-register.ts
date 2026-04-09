export function registerServiceWorker() {
  if ("serviceWorker" in navigator && import.meta.env.PROD) {
    window.addEventListener("load", async () => {
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });

        // Check for updates periodically
        setInterval(() => registration.update(), 60 * 60 * 1000); // Every hour

        // Notify user of new version
        registration.addEventListener("updatefound", () => {
          const newWorker = registration.installing;
          if (!newWorker) return;
          newWorker.addEventListener("statechange", () => {
            if (newWorker.state === "activated" && navigator.serviceWorker.controller) {
              // New version available — could show a toast here
              if (import.meta.env.DEV) console.log("[SW] New version available. Refresh to update.");
            }
          });
        });
      } catch (err) {
        if (import.meta.env.DEV) console.log("[SW] Registration failed:", err);
      }
    });
  }
}
