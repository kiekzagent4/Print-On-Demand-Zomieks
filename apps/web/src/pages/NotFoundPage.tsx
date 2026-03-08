export function NotFoundPage() {
  return (
    <div style={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      minHeight: "80vh",
      padding: "2rem",
      textAlign: "center",
      fontFamily: "var(--font-family, Inter, system-ui, sans-serif)",
    }}>
      <div style={{
        fontSize: "8rem",
        fontWeight: 900,
        lineHeight: 1,
        background: "linear-gradient(135deg, #7b2cbf 0%, #6366f1 50%, #14b8a6 100%)",
        WebkitBackgroundClip: "text",
        WebkitTextFillColor: "transparent",
        marginBottom: "0.5rem",
      }}>
        404
      </div>
      <h1 style={{
        fontSize: "1.5rem",
        fontWeight: 700,
        color: "var(--color-text, #1a1a2e)",
        margin: "0 0 0.75rem",
      }}>
        Page not found
      </h1>
      <p style={{
        fontSize: "1rem",
        color: "var(--color-text-muted, #6b7280)",
        maxWidth: 420,
        margin: "0 0 2rem",
        lineHeight: 1.6,
      }}>
        The page you're looking for doesn't exist or has been moved.
      </p>
      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
        <a
          href="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            padding: "0.65rem 1.5rem",
            borderRadius: "var(--radius-md, 8px)",
            background: "var(--gradient-primary, linear-gradient(135deg, #7b2cbf, #6366f1))",
            color: "white",
            fontWeight: 600,
            fontSize: "0.9rem",
            textDecoration: "none",
            transition: "transform 0.2s, box-shadow 0.2s",
            boxShadow: "0 4px 16px rgba(123, 44, 191, 0.2)",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-2px)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.transform = ""; }}
        >
          Go Home
        </a>
        <a
          href="/track-order"
          style={{
            display: "inline-flex",
            alignItems: "center",
            padding: "0.65rem 1.5rem",
            borderRadius: "var(--radius-md, 8px)",
            background: "rgba(0,0,0,0.04)",
            color: "var(--color-text, #1a1a2e)",
            fontWeight: 600,
            fontSize: "0.9rem",
            textDecoration: "none",
            border: "1px solid rgba(0,0,0,0.08)",
            transition: "background 0.2s",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(0,0,0,0.07)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(0,0,0,0.04)"; }}
        >
          Track an Order
        </a>
      </div>
    </div>
  );
}
