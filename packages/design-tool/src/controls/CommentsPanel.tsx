/* ------------------------------------------------------------------ *
 *  #19: CommentsPanel — collaborative comments on design canvas        *
 * ------------------------------------------------------------------ */

import { useState, useCallback } from "react";
import type { DesignComment } from "../engine/types";
import { uid } from "../engine/types";

const BRAND_COLOR = "#7b2cbf";

type CommentsPanelProps = {
  comments: DesignComment[];
  onCommentsChange: (comments: DesignComment[]) => void;
  /** When true, next click on canvas places a comment. */
  isPlacing: boolean;
  onStartPlacing: () => void;
  onCancelPlacing: () => void;
  authorName?: string;
};

export function CommentsPanel({
  comments,
  onCommentsChange,
  isPlacing,
  onStartPlacing,
  onCancelPlacing,
  authorName = "Designer",
}: CommentsPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const handleResolve = useCallback((id: string) => {
    onCommentsChange(
      comments.map((c) => c.id === id ? { ...c, resolved: !c.resolved } : c)
    );
  }, [comments, onCommentsChange]);

  const handleDelete = useCallback((id: string) => {
    onCommentsChange(comments.filter((c) => c.id !== id));
  }, [comments, onCommentsChange]);

  const handleEditSave = useCallback((id: string) => {
    if (!editText.trim()) return;
    onCommentsChange(
      comments.map((c) => c.id === id ? { ...c, text: editText.trim() } : c)
    );
    setEditingId(null);
    setEditText("");
  }, [comments, onCommentsChange, editText]);

  const unresolvedCount = comments.filter((c) => !c.resolved).length;
  const resolvedCount = comments.filter((c) => c.resolved).length;

  const btnStyle: React.CSSProperties = {
    padding: "5px 10px", borderRadius: 8,
    border: "1px solid rgba(0,0,0,0.06)", background: "#fff",
    cursor: "pointer", fontSize: "0.72rem", fontWeight: 600,
    color: "#475569",
  };

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {/* Add comment button */}
      <button
        type="button"
        onClick={isPlacing ? onCancelPlacing : onStartPlacing}
        style={{
          padding: "8px 12px", borderRadius: 10,
          border: "none",
          background: isPlacing
            ? "linear-gradient(135deg, #ef4444, #f87171)"
            : `linear-gradient(135deg, ${BRAND_COLOR}, #c084fc)`,
          cursor: "pointer", fontSize: "0.78rem", fontWeight: 700,
          color: "#fff", textAlign: "center",
          display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
        }}
      >
        {isPlacing ? (
          <>Cancel Placement</>
        ) : (
          <>
            <span style={{ fontSize: "1rem" }}>+</span>
            Add Comment (click on canvas)
          </>
        )}
      </button>

      {isPlacing && (
        <div style={{
          padding: "8px 12px", borderRadius: 8,
          background: "rgba(250,204,21,0.1)", border: "1px solid rgba(250,204,21,0.3)",
          fontSize: "0.72rem", color: "#92400e", textAlign: "center",
        }}>
          Click anywhere on the canvas to place a comment pin
        </div>
      )}

      {/* Stats */}
      <div style={{ display: "flex", gap: 12, fontSize: "0.7rem", color: "#64748b" }}>
        <span>{unresolvedCount} open</span>
        <span>{resolvedCount} resolved</span>
      </div>

      {/* Comment list */}
      {comments.length === 0 && (
        <div style={{ padding: "20px 0", textAlign: "center", color: "#94a3b8", fontSize: "0.78rem" }}>
          No comments yet. Click "Add Comment" to start.
        </div>
      )}

      {comments.map((comment, index) => {
        const unresolvedIndex = comments.filter((c, ci) => !c.resolved && ci <= index).length;
        return (
          <div
            key={comment.id}
            style={{
              padding: "10px 12px", borderRadius: 10,
              background: comment.resolved ? "rgba(0,0,0,0.02)" : "rgba(250,204,21,0.05)",
              border: `1px solid ${comment.resolved ? "rgba(0,0,0,0.04)" : "rgba(250,204,21,0.2)"}`,
              opacity: comment.resolved ? 0.6 : 1,
            }}
          >
            {/* Header */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <div style={{
                width: 22, height: 22, borderRadius: "50%",
                background: comment.resolved ? "#94a3b8" : "rgba(250,204,21,0.9)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: "0.65rem", fontWeight: 700, color: comment.resolved ? "#fff" : "#1e293b",
              }}>
                {comment.resolved ? "✓" : unresolvedIndex}
              </div>
              <span style={{ fontSize: "0.7rem", fontWeight: 600, color: "#475569" }}>{comment.author}</span>
              <span style={{ fontSize: "0.6rem", color: "#94a3b8", marginLeft: "auto" }}>
                {new Date(comment.timestamp).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>

            {/* Text */}
            {editingId === comment.id ? (
              <div style={{ display: "flex", gap: 4, marginBottom: 6 }}>
                <input
                  type="text"
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleEditSave(comment.id); if (e.key === "Escape") setEditingId(null); }}
                  autoFocus
                  style={{
                    flex: 1, padding: "4px 8px", fontSize: "0.75rem",
                    border: "1px solid rgba(0,0,0,0.1)", borderRadius: 6,
                    background: "#fff", outline: "none",
                  }}
                />
                <button type="button" onClick={() => handleEditSave(comment.id)} style={{ ...btnStyle, padding: "4px 8px", fontSize: "0.65rem" }}>
                  Save
                </button>
              </div>
            ) : (
              <p style={{ fontSize: "0.78rem", color: "#1e293b", margin: "0 0 8px", lineHeight: 1.4 }}>
                {comment.text}
              </p>
            )}

            {/* Position indicator */}
            <div style={{ fontSize: "0.6rem", color: "#94a3b8", marginBottom: 6 }}>
              at ({Math.round(comment.x)}, {Math.round(comment.y)})
            </div>

            {/* Actions */}
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                onClick={() => handleResolve(comment.id)}
                style={{
                  ...btnStyle,
                  fontSize: "0.65rem", padding: "3px 8px",
                  color: comment.resolved ? "#16a34a" : "#94a3b8",
                  background: comment.resolved ? "rgba(22,163,74,0.05)" : "#fff",
                }}
              >
                {comment.resolved ? "Reopen" : "Resolve"}
              </button>
              {editingId !== comment.id && (
                <button
                  type="button"
                  onClick={() => { setEditingId(comment.id); setEditText(comment.text); }}
                  style={{ ...btnStyle, fontSize: "0.65rem", padding: "3px 8px" }}
                >
                  Edit
                </button>
              )}
              <button
                type="button"
                onClick={() => handleDelete(comment.id)}
                style={{ ...btnStyle, fontSize: "0.65rem", padding: "3px 8px", color: "#ef4444" }}
              >
                Delete
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Helper: create a new comment at the given canvas position.
 * Used by the parent when the user clicks on the canvas while in "placing" mode.
 */
export function createComment(x: number, y: number, text: string, author: string): DesignComment {
  return {
    id: uid(),
    x,
    y,
    text,
    author,
    timestamp: new Date().toISOString(),
    resolved: false,
  };
}
