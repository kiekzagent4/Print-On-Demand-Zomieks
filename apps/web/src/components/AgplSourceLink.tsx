interface AgplSourceLinkProps {
  style?: React.CSSProperties;
  className?: string;
}

export function AgplSourceLink({ style, className }: AgplSourceLinkProps) {
  return (
    <a
      href="https://github.com/zomieks/ZomieksPOD"
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      style={{
        color: "#64748b",
        fontSize: "0.75rem",
        textDecoration: "none",
        ...style,
      }}
    >
      Source (AGPL-3.0)
    </a>
  );
}
