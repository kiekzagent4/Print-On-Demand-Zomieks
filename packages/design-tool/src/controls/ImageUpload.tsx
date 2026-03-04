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
    <div style={{ display: "grid", gap: 6 }}>
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        style={{
          background: "#4f46e5",
          color: "#fff",
          border: "none",
          borderRadius: 8,
          padding: "8px 16px",
          cursor: "pointer",
          fontWeight: 600,
          fontSize: "0.85rem",
        }}
      >
        + Upload Image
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
          borderRadius: 10,
          padding: "16px 12px",
          textAlign: "center",
          fontSize: "0.78rem",
          color: "#94a3b8",
          background: dragging ? "#eef2ff" : "#f8fafc",
          transition: "background 0.15s, border-color 0.15s",
        }}
      >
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
