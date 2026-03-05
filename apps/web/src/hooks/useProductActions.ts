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
    const response = await fetch(productByIdUrl(product.id), {
      method: "PATCH",
      headers: withJsonContentType(sessionHeaders),
      body: JSON.stringify(mapProductToSavePayload(product))
    });

    if (!ensureResponseOk(response, onError, PRODUCT_SAVE_FAILED_ERROR)) {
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

    const response = await fetch(buildProductsUrl(apiBaseUrl), {
      method: "POST",
      headers: withJsonContentType(sessionHeaders),
      body: JSON.stringify(draft)
    });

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
   */
  const uploadDesignAsset = async (blob: Blob): Promise<string | null> => {
    const formData = new FormData();
    formData.append("file", blob, "design.png");

    const response = await fetch(`${apiBaseUrl}/seller/assets`, {
      method: "POST",
      headers: withSessionHeaders(sessionHeaders),
      body: formData,
    });

    if (!response.ok) {
      onError("Failed to upload design image.");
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
