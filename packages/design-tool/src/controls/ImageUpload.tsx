/* ------------------------------------------------------------------ *
 *  ImageUpload — file picker + drag-and-drop for design images        *
 * ------------------------------------------------------------------ */

import { useCallback, useRef, useState } from "react";

type ImageUploadProps = {
  onAddImage: (url: string, fileName: string) => void;
  /** Called when user clicks "Remove Background" on a selected image */
  onRemoveBackground?: () => void;
  /** Whether an image object is currently selected */
  hasSelectedImage?: boolean;
};

export function ImageUpload({ onAddImage, onRemoveBackground, hasSelectedImage }: ImageUploadProps) {
  const fileRef = useRef<HTMLInputElement>(null!);
  const [dragging, setDragging] = useState(false);
  const [removing, setRemoving] = useState(false);

  const processFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith("image/")) return;
      const url = URL.createObjectURL(file);
      onAddImage(url, file.name);
    },
    [onAddImage],
  );

  const onFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) processFile(file);
      e.target.value = "";
    },
    [processFile],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) processFile(file);
    },
    [processFile],
  );

  const handleRemoveBg = useCallback(async () => {
    if (!onRemoveBackground) return;
    setRemoving(true);
    try { await onRemoveBackground(); } catch { /* ignore */ }
    setRemoving(false);
  }, [onRemoveBackground]);

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        style={{
          background: "linear-gradient(135deg, #4f46e5, #6366f1)",
          color: "#fff",
          border: "none",
          borderRadius: 14,
          padding: "11px 16px",
          cursor: "pointer",
          fontWeight: 600,
          fontSize: "0.85rem",
          boxShadow: "0 4px 14px rgba(79,70,229,0.18)",
          transition: "all 0.25s ease",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
        }}
      >
        <span style={{ fontSize: "1rem" }}>&#128444;&#65039;</span> Upload Image
      </button>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        style={{
          border: `2px dashed ${dragging ? "rgba(79,70,229,0.5)" : "rgba(0,0,0,0.1)"}`,
          borderRadius: 16,
          padding: "22px 14px",
          textAlign: "center",
          fontSize: "0.78rem",
          color: dragging ? "#4f46e5" : "#94a3b8",
          background: dragging ? "rgba(238,242,255,0.6)" : "rgba(255,255,255,0.3)",
          backdropFilter: "blur(8px)",
          WebkitBackdropFilter: "blur(8px)",
          transition: "all 0.25s ease",
          cursor: "pointer",
        }}
        onClick={() => fileRef.current?.click()}
      >
        <div style={{ marginBottom: 4, fontSize: "1.2rem" }}>&#128193;</div>
        or drag & drop an image here
      </div>

      {/* Remove Background button — shows when an image is selected */}
      {hasSelectedImage && onRemoveBackground && (
        <button
          type="button"
          className="btn-primary"
          onClick={handleRemoveBg}
          disabled={removing}
          style={{
            padding: "10px 16px",
            borderRadius: 12,
            border: "none",
            background: removing ? "#e2e8f0" : "linear-gradient(135deg, #7b2cbf, #c084fc)",
            color: removing ? "#94a3b8" : "#fff",
            fontWeight: 700,
            fontSize: "0.82rem",
            cursor: removing ? "wait" : "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            transition: "all 0.2s",
          }}
        >
          {removing ? (
            <>
              <span style={{ display: "inline-block", width: 14, height: 14, border: "2px solid #94a3b8", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
              Removing...
            </>
          ) : (
            <>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 5h14v14H5z" opacity="0.3" />
                <path d="M9 3H5a2 2 0 0 0-2 2v4" />
                <path d="M15 3h4a2 2 0 0 1 2 2v4" />
                <path d="M9 21H5a2 2 0 0 1-2-2v-4" />
                <path d="M15 21h4a2 2 0 0 0 2-2v-4" />
              </svg>
              Remove Background
            </>
          )}
        </button>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        onChange={onFileChange}
        style={{ display: "none" }}
      />
    </div>
  );
}
