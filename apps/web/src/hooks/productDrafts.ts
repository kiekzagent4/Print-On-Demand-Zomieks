import type { Product } from "../types";

type ProductCreateDraft = {
  name: string;
  basePrice: number;
  markup: number;
  status: "draft";
  designText: string;
  designImageUrl: string | null;
  tshirtColor: string;
};

export function buildNewProductDraft(): ProductCreateDraft {
  return {
    name: "New Product",
    basePrice: 180,
    markup: 50,
    status: "draft",
    designText: "",
    designImageUrl: null,
    tshirtColor: "#FFFFFF",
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
    tshirtColor: draft.tshirtColor,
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
    tshirtColor: product.tshirtColor,
  };
}
