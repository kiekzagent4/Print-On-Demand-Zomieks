/* ------------------------------------------------------------------ *
 *  ImageUpload — file picker + drag-and-drop for design images        *
 * ------------------------------------------------------------------ */

import { useCallback, useRef, useState } from "react";

type ImageUploadProps = {
  onAddImage: (url: string, fileName: string) => void;
};

export function ImageUpload({ onAddImage }: ImageUploadProps) {
  const fileRef = useRef<HTMLInputElement>(null!);
  const [dragging, setDragging] = useState(false);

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

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        style={{
          background: "linear-gradient(135deg, #4f46e5, #6366f1)",
          color: "#fff",
          border: "none",
          borderRadius: 10,
          padding: "10px 16px",
          cursor: "pointer",
          fontWeight: 600,
          fontSize: "0.85rem",
          boxShadow: "0 2px 8px rgba(79,70,229,0.25)",
          transition: "all 0.2s ease",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
        }}
      >
        <span style={{ fontSize: "1rem" }}>🖼️</span> Upload Image
      </button>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        style={{
          border: `2px dashed ${dragging ? "#4f46e5" : "#cbd5e1"}`,
          borderRadius: 12,
          padding: "20px 12px",
          textAlign: "center",
          fontSize: "0.78rem",
          color: dragging ? "#4f46e5" : "#94a3b8",
          background: dragging ? "#eef2ff" : "#fafbfc",
          transition: "all 0.2s ease",
          cursor: "pointer",
        }}
        onClick={() => fileRef.current?.click()}
      >
        <div style={{ marginBottom: 4, fontSize: "1.2rem" }}>📁</div>
        or drag & drop an image here
      </div>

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
