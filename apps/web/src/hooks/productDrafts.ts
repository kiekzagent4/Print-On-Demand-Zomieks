import type { Product } from "../types";

type ProductCreateDraft = {
  name: string;
  description: string;
  basePrice: number;
  markup: number;
  status: "draft";
  designText: string;
  designImageUrl: string | null;
  designImageUrlBack: string | null;
  designJson: string | null;
  designJsonBack: string | null;
  mockupImageUrlFront: string | null;
  mockupImageUrlBack: string | null;
  tshirtColor: string;
  sellableColors: string;
  previewColor: string;
  availableSizes: string;
  templateId: string | null;
  tags?: string[];
  collectionIds?: string[];
};

export function buildNewProductDraft(): ProductCreateDraft {
  return {
    name: "New Product",
    description: "",
    basePrice: 180,
    markup: 50,
    status: "draft",
    designText: "",
    designImageUrl: null,
    designImageUrlBack: null,
    designJson: null,
    designJsonBack: null,
    mockupImageUrlFront: null,
    mockupImageUrlBack: null,
    tshirtColor: "#1A1A1A",
    sellableColors: JSON.stringify(["#FFFFFF", "#1A1A1A"]),
    previewColor: "#1A1A1A",
    availableSizes: JSON.stringify(["S", "M", "L", "XL", "2XL", "3XL"]),
    templateId: null,
  };
}

export function mapDraftToProduct(id: string, draft: ProductCreateDraft): Product {
  return {
    id,
    name: draft.name,
    description: draft.description,
    basePrice: draft.basePrice,
    markup: draft.markup,
    designText: draft.designText,
    designImageUrl: draft.designImageUrl,
    designImageUrlBack: draft.designImageUrlBack,
    designJson: draft.designJson,
    designJsonBack: draft.designJsonBack,
    mockupImageUrlFront: draft.mockupImageUrlFront,
    mockupImageUrlBack: draft.mockupImageUrlBack,
    tshirtColor: draft.tshirtColor,
    sellableColors: JSON.parse(draft.sellableColors),
    previewColor: draft.previewColor,
    availableSizes: JSON.parse(draft.availableSizes),
    templateId: draft.templateId,
    status: draft.status,
    tags: draft.tags,
    collectionIds: draft.collectionIds,
  };
}

export function mapProductToSavePayload(product: Product) {
  return {
    name: product.name,
    description: product.description,
    basePrice: product.basePrice,
    markup: product.markup,
    status: product.status,
    designText: product.designText,
    designImageUrl: product.designImageUrl,
    designImageUrlBack: product.designImageUrlBack,
    designJson: product.designJson,
    designJsonBack: product.designJsonBack,
    mockupImageUrlFront: product.mockupImageUrlFront,
    mockupImageUrlBack: product.mockupImageUrlBack,
    // Preset-variant URLs — optional; API treats null as "keep existing".
    mockupCardUrlFront: product.mockupCardUrlFront ?? null,
    mockupHeroUrlFront: product.mockupHeroUrlFront ?? null,
    // OG share card; same null-is-keep-existing semantics.
    ogImageUrl: product.ogImageUrl ?? null,
    // Thumbhash is optional — omitted for products saved before the column
    // landed. The API treats null as "keep existing".
    thumbhash: product.thumbhash ?? null,
    tshirtColor: product.tshirtColor,
    sellableColors: JSON.stringify(product.sellableColors),
    previewColor: product.previewColor,
    availableSizes: JSON.stringify(product.availableSizes),
    templateId: product.templateId,
    tags: product.tags,
    collectionIds: product.collectionIds,
    partnerId: product.partnerId,
    partnerTemplateId: product.partnerTemplateId,
  };
}
