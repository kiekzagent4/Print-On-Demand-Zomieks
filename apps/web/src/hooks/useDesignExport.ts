/* ------------------------------------------------------------------ *
 *  useDesignExport — uploads the finished design PNG to the asset API  *
 * ------------------------------------------------------------------ */

import { useCallback, useState } from "react";

type UseDesignExportArgs = {
  apiBaseUrl: string;
  sessionHeaders: Record<string, string>;
};

/**
 * Returns a function that uploads a Blob to `POST /seller/assets` and
 * returns the public asset URL.
 */
export function useDesignExport({ apiBaseUrl, sessionHeaders }: UseDesignExportArgs) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const uploadDesign = useCallback(
    async (blob: Blob, fileName = "design.png"): Promise<string | null> => {
      setUploading(true);
      setUploadError(null);
      try {
        const formData = new FormData();
        formData.append("file", blob, fileName);

        const response = await fetch(`${apiBaseUrl}/seller/assets`, {
          method: "POST",
          headers: sessionHeaders,
          body: formData,
        });

        if (!response.ok) {
          const text = await response.text();
          setUploadError(text || "Upload failed");
          return null;
        }

        const data = await response.json() as { assetUrl?: string };
        const assetUrl = data.assetUrl ?? null;
        return assetUrl ? `${apiBaseUrl}${assetUrl}` : null;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Upload failed";
        setUploadError(msg);
        return null;
      } finally {
        setUploading(false);
      }
    },
    [apiBaseUrl, sessionHeaders],
  );

  return { uploadDesign, uploading, uploadError };
}
