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
import { registerServiceWorker } from "./lib/sw-register";
import { ClaudeSelector } from "./dev/ClaudeSelector";

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "100vh",
          padding: "2rem",
          textAlign: "center",
          fontFamily: "Inter, system-ui, sans-serif",
        }}>
          <div style={{
            width: 64,
            height: 64,
            borderRadius: "50%",
            background: "linear-gradient(135deg, #ef4444 0%, #f97316 100%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: "1.5rem",
            color: "white",
            fontSize: "1.75rem",
            fontWeight: 700,
          }}>
            !
          </div>
          <h1 style={{
            fontSize: "1.5rem",
            fontWeight: 700,
            color: "#1a1a2e",
            margin: "0 0 0.75rem",
          }}>
            Something went wrong
          </h1>
          <p style={{
            fontSize: "1rem",
            color: "#6b7280",
            maxWidth: 420,
            margin: "0 0 0.5rem",
            lineHeight: 1.6,
          }}>
            An unexpected error occurred. Please reload the page.
          </p>
          <p style={{
            fontSize: "0.8rem",
            color: "#9ca3af",
            maxWidth: 420,
            margin: "0 0 2rem",
          }}>
            {this.state.error.message}
          </p>
          <div style={{ display: "flex", gap: "0.75rem" }}>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: "0.65rem 1.5rem",
                borderRadius: 8,
                background: "linear-gradient(135deg, #7b2cbf, #6366f1)",
                color: "white",
                fontWeight: 600,
                fontSize: "0.9rem",
                border: "none",
                cursor: "pointer",
              }}
            >
              Reload Page
            </button>
            <a
              href="/"
              style={{
                padding: "0.65rem 1.5rem",
                borderRadius: 8,
                background: "rgba(0,0,0,0.04)",
                color: "#1a1a2e",
                fontWeight: 600,
                fontSize: "0.9rem",
                textDecoration: "none",
                border: "1px solid rgba(0,0,0,0.08)",
              }}
            >
              Go Home
            </a>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
      {import.meta.env.DEV && <ClaudeSelector />}
    </ErrorBoundary>
  </React.StrictMode>
);

registerServiceWorker();
