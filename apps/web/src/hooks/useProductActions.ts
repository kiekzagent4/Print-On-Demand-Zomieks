import type { Product } from "../types";
import type { Dispatch, SetStateAction } from "react";
import type { SessionHeaders } from "./sessionHeaders.types";
import { withAdminJsonContentType, withJsonContentType, withSessionHeaders } from "./requestHeaders";
import { buildNewProductDraft, mapDraftToProduct, mapProductToSavePayload } from "./productDrafts";
import type { CreatedIdResponse } from "./actionApi.types";
import {
  PRODUCT_ADMIN_PRICING_UPDATE_FAILED_ERROR,
  PRODUCT_ADMIN_PRODUCT_ID_REQUIRED_ERROR,
  PRODUCT_CREATE_FAILED_LOCAL_FALLBACK_ERROR,
  PRODUCT_DELETE_FAILED_ERROR,
  PRODUCT_SAVE_FAILED_ERROR
} from "./actionErrors.constants";
import { formatListingLimitReachedError } from "./actionErrors.formatters";
import { buildAdminProductPricingUrl, buildProductByIdUrl, buildProductsUrl } from "./productEndpoints";
import type { AsyncVoid } from "./async.types";
import { readJson } from "../lib/apiClient";
import { refreshAccessToken } from "../context/AuthContext";
import { ensureResponseOk } from "./responseGuards";

type UseProductActionsArgs = {
  apiBaseUrl: string;
  sessionHeaders: SessionHeaders;
  products: Product[];
  listingLimit: number;
  adminProductId: string;
  adminBasePrice: number;
  setProducts: Dispatch<SetStateAction<Product[]>>;
  onError: (message: string) => void;
  clearError: () => void;
  refreshProducts: AsyncVoid;
};

export function useProductActions({
  apiBaseUrl,
  sessionHeaders,
  products,
  listingLimit,
  adminProductId,
  adminBasePrice,
  setProducts,
  onError,
  clearError,
  refreshProducts
}: UseProductActionsArgs) {
  const productByIdUrl = (productId: string) => buildProductByIdUrl(apiBaseUrl, productId);

  const getRequiredAdminProductId = () => {
    const trimmedProductId = adminProductId.trim();
    if (!trimmedProductId) {
      onError(PRODUCT_ADMIN_PRODUCT_ID_REQUIRED_ERROR);
      return null;
    }

    return trimmedProductId;
  };

  const updateProductMarkup = (id: string, markup: number) => {
    setProducts((current) => current.map((product) => (product.id === id ? { ...product, markup } : product)));
  };

  const removeProduct = async (id: string) => {
    try {
      const response = await fetch(productByIdUrl(id), {
        method: "DELETE",
        headers: sessionHeaders
      });

      if (!ensureResponseOk(response, onError, PRODUCT_DELETE_FAILED_ERROR)) {
        return;
      }

      setProducts((current) => current.filter((product) => product.id !== id));
    } catch {
      onError(PRODUCT_DELETE_FAILED_ERROR);
    }
  };

  const saveProduct = async (product: Product) => {
    const body = JSON.stringify(mapProductToSavePayload(product));
    let response = await fetch(productByIdUrl(product.id), {
      method: "PATCH",
      headers: withJsonContentType(sessionHeaders),
      body
    });

    // Retry once with refreshed token on 401 or 403 (expired/stale token)
    if (response.status === 401 || response.status === 403) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        response = await fetch(productByIdUrl(product.id), {
          method: "PATCH",
          headers: withJsonContentType({ Authorization: `Bearer ${newToken}` }),
          body
        });
      }
    }

    if (!response.ok) {
      let serverMsg = PRODUCT_SAVE_FAILED_ERROR;
      try {
        const errBody = await response.json() as { error?: string };
        if (errBody.error) serverMsg = `Failed to save: ${errBody.error}`;
      } catch { /* use default */ }
      onError(serverMsg);
      return;
    }

    clearError();
    await refreshProducts();
  };

  const addProduct = async (): Promise<string | null> => {
    if (products.length >= listingLimit) {
      onError(formatListingLimitReachedError(listingLimit));
      return null;
    }

    const draft = buildNewProductDraft();
    const body = JSON.stringify(draft);

    let response = await fetch(buildProductsUrl(apiBaseUrl), {
      method: "POST",
      headers: withJsonContentType(sessionHeaders),
      body
    });

    // Retry once with refreshed token on 401 or 403 (expired/stale token)
    if (response.status === 401 || response.status === 403) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        response = await fetch(buildProductsUrl(apiBaseUrl), {
          method: "POST",
          headers: withJsonContentType({ Authorization: `Bearer ${newToken}` }),
          body
        });
      }
    }

    if (!response.ok) {
      const localProduct = mapDraftToProduct(crypto.randomUUID(), draft);
      setProducts((current) => [localProduct, ...current]);
      onError(PRODUCT_CREATE_FAILED_LOCAL_FALLBACK_ERROR);
      return localProduct.id;
    }

    const payload = await readJson<CreatedIdResponse>(response);
    setProducts((current) => [mapDraftToProduct(payload.id, draft), ...current]);
    return payload.id;
  };

  const adminUpdateProductPricing = async () => {
    const requiredAdminProductId = getRequiredAdminProductId();
    if (!requiredAdminProductId) {
      return;
    }

    const response = await fetch(buildAdminProductPricingUrl(apiBaseUrl, requiredAdminProductId), {
      method: "PATCH",
      headers: withAdminJsonContentType(sessionHeaders),
      body: JSON.stringify({
        basePrice: adminBasePrice
      })
    });

    if (!ensureResponseOk(response, onError, PRODUCT_ADMIN_PRICING_UPDATE_FAILED_ERROR)) {
      return;
    }

    clearError();
    await refreshProducts();
  };

  /**
   * Upload a design image blob to R2 via the /seller/assets endpoint.
   * Returns the permanent URL (relative to API), or null on failure.
   * Automatically retries once with a refreshed token on 401.
   */
  const uploadDesignAsset = async (blob: Blob): Promise<string | null> => {
    const attemptUpload = async (headers: SessionHeaders): Promise<Response> => {
      const formData = new FormData();
      formData.append("file", blob, "design.png");
      return fetch(`${apiBaseUrl}/seller/assets`, {
        method: "POST",
        headers: withSessionHeaders(headers),
        body: formData,
      });
    };

    let response = await attemptUpload(sessionHeaders);

    // If token expired or role mismatch, refresh and retry once
    if (response.status === 401 || response.status === 403) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        response = await attemptUpload({ Authorization: `Bearer ${newToken}` });
      }
    }

    if (!response.ok) {
      const body = await response.json().catch(() => ({} as Record<string, string>));
      const detail = (body as Record<string, string>).error || `HTTP ${response.status}`;
      onError(`Failed to upload design image: ${detail}`);
      return null;
    }

    const payload = await readJson<{ assetId: string; assetUrl: string }>(response);
    return `${apiBaseUrl}${payload.assetUrl}`;
  };

  /**
   * Publish or unpublish a product. Enforces plan listing limit on publish.
   */
  const publishProduct = async (product: Product, publish: boolean) => {
    if (publish) {
      const publishedCount = products.filter((p) => p.status === "published").length;
      if (publishedCount >= listingLimit) {
        onError(`You can only have ${listingLimit} published product${listingLimit === 1 ? "" : "s"} on your current plan. Upgrade for more.`);
        return;
      }
    }

    await saveProduct({ ...product, status: publish ? "published" : "draft" });

  };

  return {
    updateProductMarkup,
    removeProduct,
    saveProduct,
    addProduct,
    uploadDesignAsset,
    publishProduct,
    adminUpdateProductPricing
  };
}
