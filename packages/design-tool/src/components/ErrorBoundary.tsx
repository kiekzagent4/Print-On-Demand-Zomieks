import { Component, type ReactNode } from "react";

interface Props { children: ReactNode; }
interface State { hasError: boolean; error: Error | null; }

export class DesignToolErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("DesignTool crashed:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          padding: "3rem 2rem", gap: 16, minHeight: 400,
          background: "linear-gradient(165deg, #f1f0fb 0%, #e8eaf6 30%, #f0f4f8 100%)",
          borderRadius: 16,
        }}>
          <div style={{ fontSize: "2.5rem" }}>⚠️</div>
          <h2 style={{ margin: 0, fontSize: "1.2rem", color: "#1e293b", fontWeight: 700 }}>
            Design editor encountered an error
          </h2>
          <p style={{ margin: 0, fontSize: "0.85rem", color: "#64748b", textAlign: "center", maxWidth: 400 }}>
            {this.state.error?.message ?? "Something went wrong."}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, error: null })}
            style={{
              background: "linear-gradient(135deg, #4f46e5, #6366f1)",
              color: "#fff", border: "none", borderRadius: 12,
              padding: "10px 24px", cursor: "pointer", fontWeight: 700,
              fontSize: "0.85rem", boxShadow: "0 4px 14px rgba(79,70,229,0.2)",
            }}
          >
            Try Again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
