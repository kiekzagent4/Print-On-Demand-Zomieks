/**
 * Unit tests for engine/types.ts — uid() and type definitions
 */
import { describe, it, expect } from "vitest";
import { uid } from "../engine/types";

describe("uid", () => {
  it("should generate a non-empty string", () => {
    const id = uid();
    expect(id).toBeTypeOf("string");
    expect(id.length).toBeGreaterThan(0);
  });

  it("should generate strings of variable length (up to 8 characters)", () => {
    // Math.random().toString(36).slice(2, 10) produces variable length
    // due to trailing zeros in base-36 conversion
    for (let i = 0; i < 100; i++) {
      const id = uid();
      expect(id.length).toBeLessThanOrEqual(8);
      expect(id.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("should only contain alphanumeric characters", () => {
    for (let i = 0; i < 100; i++) {
      expect(uid()).toMatch(/^[a-z0-9]+$/);
    }
  });

  it("should generate unique IDs", () => {
    const ids = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      ids.add(uid());
    }
    // With 1000 IDs, we should have very high uniqueness
    expect(ids.size).toBeGreaterThan(990);
  });
});
