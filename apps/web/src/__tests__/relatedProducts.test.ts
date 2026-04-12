/**
 * Unit tests for the shared similarity scoring used by RelatedProducts (PDP)
 * and CartCrossSell (cart drawer).
 */
import { describe, it, expect } from "vitest";
import { similarityScore, pickRelated, type ScorableProduct } from "../lib/relatedProducts";

const make = (over: Partial<ScorableProduct> & { id: string }): ScorableProduct => ({
  price: 250,
  sellerSlug: "store-a",
  ...over,
});

describe("similarityScore", () => {
  it("returns 0 for identical product ids", () => {
    const a = make({ id: "p1" });
    expect(similarityScore(a, a)).toBe(0);
  });

  it("rewards same template (+10)", () => {
    // price 0 on both sides skips the price bonus, isolating the template signal
    const a = make({ id: "p1", templateId: "t1", sellerSlug: "x", price: 0 });
    const b = make({ id: "p2", templateId: "t1", sellerSlug: "y", price: 0 });
    expect(similarityScore(a, b)).toBe(10);
  });

  it("rewards same seller (+5)", () => {
    // distant prices (ratio 0.001) skip the price bonus
    const a = make({ id: "p1", sellerSlug: "store-a", price: 1 });
    const b = make({ id: "p2", sellerSlug: "store-a", price: 1000 });
    expect(similarityScore(a, b)).toBe(5);
  });

  it("rewards overlapping tags (+2 each)", () => {
    const a = make({ id: "p1", sellerSlug: "x", price: 0, tags: ["streetwear", "black"] });
    const b = make({ id: "p2", sellerSlug: "y", price: 0, tags: ["streetwear", "black", "graphic"] });
    expect(similarityScore(a, b)).toBe(4);
  });

  it("rewards close prices (+3 within 30%)", () => {
    const a = make({ id: "p1", sellerSlug: "x", price: 100 });
    const b = make({ id: "p2", sellerSlug: "y", price: 110 });
    expect(similarityScore(a, b)).toBe(3);
  });

  it("rewards moderately close prices (+1 within 50%)", () => {
    const a = make({ id: "p1", sellerSlug: "x", price: 100 });
    const b = make({ id: "p2", sellerSlug: "y", price: 160 });
    expect(similarityScore(a, b)).toBe(1);
  });

  it("does not reward distant prices", () => {
    const a = make({ id: "p1", sellerSlug: "x", price: 100 });
    const b = make({ id: "p2", sellerSlug: "y", price: 500 });
    expect(similarityScore(a, b)).toBe(0);
  });
});

describe("pickRelated", () => {
  const pool: ScorableProduct[] = [
    make({ id: "p1", price: 250, templateId: "tee" }),
    make({ id: "p2", price: 260, templateId: "tee" }),
    make({ id: "p3", price: 245, templateId: "hoodie" }),
    make({ id: "p4", price: 1000, templateId: "tee" }),
  ];

  it("returns empty when references or pool is empty", () => {
    expect(pickRelated([], pool, new Set(), 3)).toEqual([]);
    expect(pickRelated([pool[0]], [], new Set(), 3)).toEqual([]);
  });

  it("excludes ids in excludeIds", () => {
    const refs = [make({ id: "p1", price: 250, templateId: "tee" })];
    const result = pickRelated(refs, pool, new Set(["p1", "p2"]), 3);
    expect(result.map((p) => p.id)).not.toContain("p1");
    expect(result.map((p) => p.id)).not.toContain("p2");
  });

  it("ranks higher-similarity products first", () => {
    const refs = [make({ id: "ref", price: 250, templateId: "tee" })];
    const result = pickRelated(refs, pool, new Set(["ref"]), 3);
    // p2 shares template (+10), same seller (+5), price within 30% (+3) = 18
    // p1 same id-not-in-excludes; same seller (+5) + same template (+10) + price (+3) = 18 too
    // p3 shares seller (+5) + close price (+3) = 8
    // p4 shares template (+10) + same seller (+5) = 15 (price too far)
    expect(result[0].id === "p1" || result[0].id === "p2").toBe(true);
    expect(result.length).toBeLessThanOrEqual(3);
  });

  it("respects maxShown", () => {
    const refs = [make({ id: "ref", price: 250, templateId: "tee" })];
    expect(pickRelated(refs, pool, new Set(), 1)).toHaveLength(1);
  });

  it("aggregates scores across multiple references", () => {
    const refs = [
      make({ id: "r1", price: 250, templateId: "tee", tags: ["a"] }),
      make({ id: "r2", price: 250, templateId: "tee", tags: ["a"] }),
    ];
    const candidate = make({ id: "c1", price: 250, templateId: "tee", tags: ["a"] });
    const result = pickRelated(refs, [candidate], new Set(), 5);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("c1");
  });
});
