export type ErrorResponse = {
  error?: string;
};

export type CreatedIdResponse = {
  id: string;
};

export type CheckoutResponse = {
  orderRef: string;
  providerReference: string;
};

export type UploadAssetResponse = {
  assetUrl: string;
};
