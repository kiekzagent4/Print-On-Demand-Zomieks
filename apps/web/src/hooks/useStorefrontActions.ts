import type { PublicStorefront, StorefrontSettings, StorefrontTemplate } from "../types";
import type { SessionHeaders } from "./sessionHeaders.types";
import { withJsonContentType, withSessionHeaders } from "./requestHeaders";
import { readErrorMessage, readJson, readJsonIfOk } from "../lib/apiClient";
import { applyStorefrontVisualFields } from "./storefrontHydration";
import { buildStorefrontSettings } from "./storefrontSettings.factory";
import type { UploadAssetResponse } from "./actionApi.types";
import type { PublicStorefrontResponse, SellerStorefrontResponse } from "./storefrontApi.types";
import {
  STOREFRONT_APPLY_TEMPLATE_FAILED_ERROR,
  STOREFRONT_BANNER_UPLOAD_FAILED_ERROR,
  STOREFRONT_PUBLIC_NOT_FOUND_ERROR,
  STOREFRONT_SAVE_SETTINGS_FAILED_ERROR,
  STOREFRONT_SAVE_TEMPLATE_FAILED_ERROR
} from "./actionErrors.constants";
import {
  buildPublicStorefrontUrl,
  buildStorefrontApplyTemplateUrl,
  buildStorefrontAssetsUrl,
  buildStorefrontTemplatesUrl,
  buildStorefrontUrl
} from "./storefrontEndpoints";
import type { AsyncVoid } from "./async.types";
import { runMutation } from "./mutationRunner";

type UseStorefrontActionsArgs = {
  apiBaseUrl: string;
  sessionHeaders: SessionHeaders;
  menuLabel: string;
  bannerTitle: string;
  bannerImage: string | null;
  templateName: string;
  publicSellerId: string;
  defaultTemplates: StorefrontTemplate[];
  setMenuLabel: (value: string) => void;
  setBannerTitle: (value: string) => void;
  setBannerImage: (value: string | null) => void;
  setPublicStorefront: (value: PublicStorefront | null) => void;
  onError: (message: string) => void;
  clearError: () => void;
  refreshTemplates: AsyncVoid;
};

export function useStorefrontActions({
  apiBaseUrl,
  sessionHeaders,
  menuLabel,
  bannerTitle,
  bannerImage,
  templateName,
  publicSellerId,
  defaultTemplates,
  setMenuLabel,
  setBannerTitle,
  setBannerImage,
  setPublicStorefront,
  onError,
  clearError,
  refreshTemplates
}: UseStorefrontActionsArgs) {
  const storefrontUrl = buildStorefrontUrl(apiBaseUrl);

  const applyVisualSettings = (settings: SellerStorefrontResponse | StorefrontSettings) => {
    applyStorefrontVisualFields({
      settings,
      setMenuLabel,
      setBannerTitle,
      setBannerImage
    });
  };

  const getPublicSellerLookupId = () => {
    const trimmedSellerId = publicSellerId.trim();
    return trimmedSellerId || null;
  };

  const currentSettings = buildStorefrontSettings({
    menuLabel,
    bannerTitle,
    bannerImage
  });

  const saveStorefrontSettings = async () => {
    await runMutation({
      request: () =>
        fetch(storefrontUrl, {
          method: "PUT",
          headers: withJsonContentType(sessionHeaders),
          body: JSON.stringify(currentSettings)
        }),
      errorMessage: STOREFRONT_SAVE_SETTINGS_FAILED_ERROR,
      onError,
      onSuccess: clearError
    });
  };

  const uploadBannerAsset = async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);

    await runMutation({
      request: () =>
        fetch(buildStorefrontAssetsUrl(apiBaseUrl), {
          method: "POST",
          headers: withSessionHeaders(sessionHeaders),
          body: formData
        }),
      errorMessage: (response) => readErrorMessage(response, STOREFRONT_BANNER_UPLOAD_FAILED_ERROR),
      onError,
      onSuccess: async (response) => {
        const payload = await readJson<UploadAssetResponse>(response);
        setBannerImage(`${apiBaseUrl}${payload.assetUrl}`);
        clearError();
      }
    });
  };

  const saveTemplate = async () => {
    await runMutation({
      request: () =>
        fetch(buildStorefrontTemplatesUrl(apiBaseUrl), {
          method: "POST",
          headers: withJsonContentType(sessionHeaders),
          body: JSON.stringify({
            name: templateName,
            settings: currentSettings
          })
        }),
      errorMessage: STOREFRONT_SAVE_TEMPLATE_FAILED_ERROR,
      onError,
      onSuccess: async () => {
        await refreshTemplates();
        clearError();
      }
    });
  };

  const applyTemplate = async (templateId: string) => {
    const fromDefault = defaultTemplates.find((template) => template.id === templateId);
    if (fromDefault) {
      applyVisualSettings(fromDefault.settings);
      await fetch(storefrontUrl, {
        method: "PUT",
        headers: withJsonContentType(sessionHeaders),
        body: JSON.stringify(fromDefault.settings)
      });
      return;
    }

    await runMutation({
      request: () =>
        fetch(buildStorefrontApplyTemplateUrl(apiBaseUrl, templateId), {
          method: "POST",
          headers: withSessionHeaders(sessionHeaders)
        }),
      errorMessage: STOREFRONT_APPLY_TEMPLATE_FAILED_ERROR,
      onError,
      onSuccess: async () => {
        const storefrontResponse = await fetch(storefrontUrl, { headers: sessionHeaders });
        const payload = await readJsonIfOk<SellerStorefrontResponse>(storefrontResponse);
        if (payload) {
          applyVisualSettings(payload);
        }

        clearError();
      }
    });
  };

  const loadPublicStorefront = async () => {
    const sellerLookupId = getPublicSellerLookupId();
    if (!sellerLookupId) return;

    const response = await fetch(buildPublicStorefrontUrl(apiBaseUrl, sellerLookupId));
    if (!response.ok) {
      setPublicStorefront(null);
      onError(STOREFRONT_PUBLIC_NOT_FOUND_ERROR);
      return;
    }

    const payload = await readJson<PublicStorefrontResponse>(response);
    setPublicStorefront(payload);
    clearError();
  };

  return {
    saveStorefrontSettings,
    uploadBannerAsset,
    saveTemplate,
    applyTemplate,
    loadPublicStorefront
  };
}
