/**
 * R2 storage helpers for mockup bundle assets.
 *
 * Layout:
 *   templates/{templateId}/draft/{viewName}/{assetType}.png
 *   templates/{templateId}/draft/{viewName}/{assetType}_{colorHex}.png
 *   templates/{templateId}/v{version}/{viewName}/{assetType}.png
 */

import type { BundleAssetType } from "../types/mockup-bundle.types";

/**
 * Build the R2 key for a draft bundle asset.
 */
export function draftAssetKey(
  templateId: string,
  viewName: string,
  assetType: BundleAssetType,
  colorHex?: string,
): string {
  const colorSuffix = colorHex ? `_${colorHex.replace("#", "")}` : "";
  return `templates/${templateId}/draft/${viewName}/${assetType}${colorSuffix}.png`;
}

/**
 * Build the R2 key for a published (versioned) bundle asset.
 */
export function versionedAssetKey(
  templateId: string,
  version: number,
  viewName: string,
  assetType: BundleAssetType,
  colorHex?: string,
): string {
  const colorSuffix = colorHex ? `_${colorHex.replace("#", "")}` : "";
  return `templates/${templateId}/v${version}/${viewName}/${assetType}${colorSuffix}.png`;
}

/**
 * Build a public URL for an R2 asset, using the API base.
 */
export function bundleAssetPublicUrl(apiBase: string, r2Key: string): string {
  return `${apiBase}/bundle-assets/${r2Key}`;
}

/**
 * Validate that an asset_type string is a known bundle asset type.
 */
const VALID_ASSET_TYPES: Set<string> = new Set([
  "source", "alpha_mask", "print_mask", "shadow", "highlight", "displacement", "metadata_json", "preview",
]);

export function isValidAssetType(type: string): type is BundleAssetType {
  return VALID_ASSET_TYPES.has(type);
}

/**
 * Validate that a view_name string is valid.
 */
const VALID_VIEW_NAMES: Set<string> = new Set(["front", "back", "left_sleeve", "right_sleeve", "hood", "pocket"]);

export function isValidViewName(name: string): boolean {
  return VALID_VIEW_NAMES.has(name);
}
