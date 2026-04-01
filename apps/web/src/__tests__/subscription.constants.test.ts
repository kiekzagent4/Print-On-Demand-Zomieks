/**
 * Unit tests for subscription.constants.ts
 */
import { describe, it, expect } from "vitest";
import {
  FREE_PLAN_CODE,
  PRO_PLAN_CODE,
  FREE_LISTING_LIMIT,
  PRO_LISTING_LIMIT,
} from "../hooks/subscription.constants";

describe("subscription constants", () => {
  it("should have correct plan codes", () => {
    expect(FREE_PLAN_CODE).toBe("free");
    expect(PRO_PLAN_CODE).toBe("pro");
  });

  it("should set listing limits correctly per plan tier", () => {
    expect(FREE_LISTING_LIMIT).toBe(5);
    expect(PRO_LISTING_LIMIT).toBe(500);
  });

  it("pro plan should have a higher listing limit than free", () => {
    expect(PRO_LISTING_LIMIT).toBeGreaterThan(FREE_LISTING_LIMIT);
  });

  it("listing limits should be positive numbers", () => {
    expect(FREE_LISTING_LIMIT).toBeGreaterThan(0);
    expect(PRO_LISTING_LIMIT).toBeGreaterThan(0);
  });
});
