/**
 * Shared similarity scoring for related/cross-sell product surfaces.
 * Used by RelatedProducts (PDP) and CartCrossSell (cart drawer).
 */

export interface ScorableProduct {
  id: string;
  price: number;
  sellerSlug: string;
  templateId?: string;
  tags?: string[];
}

/**
 * Score similarity between two products. Higher = more similar.
 * Signals: same template (+10), same seller (+5), tag overlap (+2 each),
 * price within 30% (+3) or 50% (+1).
 */
export function similarityScore(a: ScorableProduct, b: ScorableProduct): number {
  if (a.id === b.id) return 0;
  let score = 0;

  if (a.templateId && b.templateId && a.templateId === b.templateId) {
    score += 10;
  }
  if (a.sellerSlug === b.sellerSlug) {
    score += 5;
  }
  if (a.tags && b.tags) {
    const aTags = new Set(a.tags);
    for (const tag of b.tags) {
      if (aTags.has(tag)) score += 2;
    }
  }
  if (a.price > 0 && b.price > 0) {
    const ratio = Math.min(a.price, b.price) / Math.max(a.price, b.price);
    if (ratio > 0.7) score += 3;
    else if (ratio > 0.5) score += 1;
  }

  return score;
}

/**
 * Pick top-N candidates from `pool` ranked by aggregate similarity to a set
 * of reference products (e.g. all items currently in the cart). Excludes any
 * candidates whose id appears in `excludeIds`.
 */
export function pickRelated<T extends ScorableProduct>(
  references: ScorableProduct[],
  pool: T[],
  excludeIds: ReadonlySet<string>,
  maxShown: number,
): T[] {
  if (references.length === 0 || pool.length === 0) return [];

  const scored = pool
    .filter((p) => !excludeIds.has(p.id))
    .map((p) => ({
      product: p,
      score: references.reduce((sum, ref) => sum + similarityScore(ref, p), 0),
    }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxShown);

  return scored.map((s) => s.product);
}
