import { joinApiUrl, joinApiUrlWithEncodedId } from "./urlBuilders";

export const STOREFRONT_ENDPOINTS = {
  storefront: "/seller/storefront",
  assets: "/seller/assets",
  templates: "/seller/storefront/templates",
  publicStoresBase: "/stores"
} as const;

export type StorefrontEndpoint = (typeof STOREFRONT_ENDPOINTS)[keyof typeof STOREFRONT_ENDPOINTS];

export function buildStorefrontUrl(apiBaseUrl: string) {
  return joinApiUrl(apiBaseUrl, STOREFRONT_ENDPOINTS.storefront);
}

export function buildStorefrontAssetsUrl(apiBaseUrl: string) {
  return joinApiUrl(apiBaseUrl, STOREFRONT_ENDPOINTS.assets);
}

export function buildStorefrontTemplatesUrl(apiBaseUrl: string) {
  return joinApiUrl(apiBaseUrl, STOREFRONT_ENDPOINTS.templates);
}

export function buildStorefrontApplyTemplateUrl(apiBaseUrl: string, templateId: string) {
  return `${joinApiUrlWithEncodedId(apiBaseUrl, STOREFRONT_ENDPOINTS.templates, templateId)}/apply`;
}

export function buildPublicStorefrontUrl(apiBaseUrl: string, sellerId: string) {
  return joinApiUrlWithEncodedId(apiBaseUrl, STOREFRONT_ENDPOINTS.publicStoresBase, sellerId);
}
