import type { Product } from "../types";

type ProductCreateDraft = {
  name: string;
  basePrice: number;
  markup: number;
  status: "draft";
  designText: string;
  designImageUrl: string | null;
  designJson: string | null;
  tshirtColor: string;
  sellableColors: string;
  previewColor: string;
};

export function buildNewProductDraft(): ProductCreateDraft {
  return {
    name: "New Product",
    basePrice: 180,
    markup: 50,
    status: "draft",
    designText: "",
    designImageUrl: null,
    designJson: null,
    tshirtColor: "#1A1A1A",
    sellableColors: JSON.stringify(["#FFFFFF", "#1A1A1A"]),
    previewColor: "#1A1A1A",
  };
}

export function mapDraftToProduct(id: string, draft: ProductCreateDraft): Product {
  return {
    id,
    name: draft.name,
    basePrice: draft.basePrice,
    markup: draft.markup,
    designText: draft.designText,
    designImageUrl: draft.designImageUrl,
    designJson: draft.designJson,
    tshirtColor: draft.tshirtColor,
    sellableColors: JSON.parse(draft.sellableColors),
    previewColor: draft.previewColor,
    status: draft.status,
  };
}

export function mapProductToSavePayload(product: Product) {
  return {
    name: product.name,
    basePrice: product.basePrice,
    markup: product.markup,
    status: product.status,
    designText: product.designText,
    designImageUrl: product.designImageUrl,
    designJson: product.designJson,
    tshirtColor: product.tshirtColor,
    sellableColors: JSON.stringify(product.sellableColors),
    previewColor: product.previewColor,
  };
}
