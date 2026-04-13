import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import "./styles/base.css";
import "./styles/forms.css";
import "./styles/buttons.css";
import "./styles/layout.css";
import "./styles/components.css";
import "./styles/pages.css";
import "./styles/website-builder.css";
import "./styles/animations.css";
// PWA removed — keeping as standard website
import { ClaudeSelector } from "./dev/ClaudeSelector";
import { ErrorBoundary } from "./components/ErrorBoundary";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
      {import.meta.env.DEV && <ClaudeSelector />}
    </ErrorBoundary>
  </React.StrictMode>
);

// Unregister any existing service workers (PWA removed)
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => {
    for (const reg of regs) reg.unregister();
  });
}
