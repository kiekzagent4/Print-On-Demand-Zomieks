import { joinApiUrl, joinApiUrlWithEncodedId } from "./urlBuilders";

export const PRODUCT_ENDPOINTS = {
  products: "/products"
} as const;

export type ProductEndpoint = (typeof PRODUCT_ENDPOINTS)[keyof typeof PRODUCT_ENDPOINTS];

export const ADMIN_PRODUCT_ENDPOINTS = {
  productsPricingBase: "/admin/products"
} as const;

export type AdminProductEndpoint = (typeof ADMIN_PRODUCT_ENDPOINTS)[keyof typeof ADMIN_PRODUCT_ENDPOINTS];

export function buildProductByIdUrl(apiBaseUrl: string, productId: string) {
  return joinApiUrlWithEncodedId(apiBaseUrl, PRODUCT_ENDPOINTS.products, productId);
}

export function buildProductsUrl(apiBaseUrl: string) {
  return joinApiUrl(apiBaseUrl, PRODUCT_ENDPOINTS.products);
}

export function buildAdminProductPricingUrl(apiBaseUrl: string, productId: string) {
  return `${joinApiUrlWithEncodedId(apiBaseUrl, ADMIN_PRODUCT_ENDPOINTS.productsPricingBase, productId)}/pricing`;
}
