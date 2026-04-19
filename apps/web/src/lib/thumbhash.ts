/**
 * Thumbhash helpers — compute a ~20-byte blur-hash from a mockup Blob during
 * publish, and decode a stored base64url hash back into a data URL for use as
 * an instant-load placeholder on storefront tiles and the PDP hero.
 *
 * Encoder lives in the seller save path; decoder lives in OptimizedImage.
 * The shared base64url codec keeps the two ends honest.
 */

import { rgbaToThumbHash, thumbHashToDataURL } from "thumbhash";

/** Max dimension fed to Thumbhash. Thumbhash itself only looks at a ~100px
 *  footprint; going smaller makes the compute cheaper on the seller's device
 *  without changing the output quality. */
const ENCODE_MAX_DIM = 100;

function u8ToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToU8(hash: string): Uint8Array | null {
  try {
    const padded = hash.replace(/-/g, "+").replace(/_/g, "/") + "==".slice((hash.length + 2) % 4 === 0 ? 2 : (hash.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/**
 * Encode a mockup Blob into a base64url-encoded Thumbhash string.
 *
 * Returns null on any failure (decode error, OffscreenCanvas unavailable,
 * thumbhash throws) — callers must treat the hash as optional. The seller's
 * publish must never fail because of a missing placeholder.
 */
export async function computeThumbhashFromBlob(blob: Blob): Promise<string | null> {
  try {
    // Downscale via createImageBitmap so we don't ship the full 3000×3600 mockup
    // into a canvas just to read its pixels back.
    const bitmap = await createImageBitmap(blob, {
      resizeWidth: ENCODE_MAX_DIM,
      resizeHeight: ENCODE_MAX_DIM,
      resizeQuality: "high",
    });
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0);
    const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    const hashBytes = rgbaToThumbHash(bitmap.width, bitmap.height, data);
    return u8ToBase64Url(hashBytes);
  } catch (err) {
    console.warn("[thumbhash] encode failed:", err);
    return null;
  }
}

/**
 * Decode a stored base64url Thumbhash string into a small data URL the
 * browser can render immediately.
 *
 * Returns null if the input isn't a valid hash so the caller can fall back
 * to the shimmer gradient without a broken <img>.
 */
export function thumbhashToDataUrl(hash: string | null | undefined): string | null {
  if (!hash) return null;
  const bytes = base64UrlToU8(hash);
  if (!bytes) return null;
  try {
    return thumbHashToDataURL(bytes);
  } catch {
    return null;
  }
}
