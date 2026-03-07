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

  it("should set listing limits to 9999 (unlimited model)", () => {
    expect(FREE_LISTING_LIMIT).toBe(9999);
    expect(PRO_LISTING_LIMIT).toBe(9999);
  });

  it("both plans should have the same listing limit (free model)", () => {
    expect(FREE_LISTING_LIMIT).toBe(PRO_LISTING_LIMIT);
  });

  it("listing limits should be positive numbers", () => {
    expect(FREE_LISTING_LIMIT).toBeGreaterThan(0);
    expect(PRO_LISTING_LIMIT).toBeGreaterThan(0);
  });
});
