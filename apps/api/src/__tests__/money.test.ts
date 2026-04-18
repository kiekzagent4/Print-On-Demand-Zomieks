import { describe, it, expect } from "vitest";
import { zarToCents, centsToZar, centsToZarString, addCentsColumnSql } from "../money";

describe("money", () => {
  describe("zarToCents", () => {
    it("rounds to the nearest cent", () => {
      expect(zarToCents(250.50)).toBe(25050);
      expect(zarToCents(0.01)).toBe(1);
      expect(zarToCents(0.005)).toBe(1); // rounds up at .5
      expect(zarToCents(0.004)).toBe(0);
    });

    it("handles strings", () => {
      expect(zarToCents("250.50")).toBe(25050);
      expect(zarToCents("0")).toBe(0);
    });

    it("returns 0 for null / undefined / empty / NaN", () => {
      expect(zarToCents(null)).toBe(0);
      expect(zarToCents(undefined)).toBe(0);
      expect(zarToCents("")).toBe(0);
      expect(zarToCents(NaN)).toBe(0);
      expect(zarToCents("abc")).toBe(0);
    });

    it("handles negative values (for debits / refunds)", () => {
      expect(zarToCents(-50.25)).toBe(-5025);
    });

    it("does not drift under repeated sum", () => {
      // The motivating example: 1000.50 - 100.49 should equal exactly 900.01
      // in cents domain, not 900.0100000000001 as it would via float subtraction.
      const a = zarToCents(1000.50);
      const b = zarToCents(100.49);
      expect(a - b).toBe(90001);
      expect(centsToZar(a - b)).toBe(900.01);
    });
  });

  describe("centsToZar", () => {
    it("converts cents back to rands", () => {
      expect(centsToZar(25050)).toBe(250.5);
      expect(centsToZar(1)).toBe(0.01);
      expect(centsToZar(0)).toBe(0);
    });

    it("handles null / undefined", () => {
      expect(centsToZar(null)).toBe(0);
      expect(centsToZar(undefined)).toBe(0);
    });
  });

  describe("centsToZarString", () => {
    it("always yields 2 decimal places", () => {
      expect(centsToZarString(25050)).toBe("250.50");
      expect(centsToZarString(1)).toBe("0.01");
      expect(centsToZarString(100000)).toBe("1000.00");
    });

    it("handles null", () => {
      expect(centsToZarString(null)).toBe("0.00");
    });
  });

  describe("addCentsColumnSql", () => {
    it("builds a VIRTUAL generated column ALTER statement", () => {
      const sql = addCentsColumnSql("seller_balances", "available_amount");
      expect(sql).toContain("ALTER TABLE seller_balances");
      expect(sql).toContain("ADD COLUMN available_amount_cents INTEGER");
      expect(sql).toContain("GENERATED ALWAYS AS");
      expect(sql).toContain("VIRTUAL");
      expect(sql).toContain("CAST(ROUND(COALESCE(available_amount, 0) * 100) AS INTEGER)");
    });
  });
});
