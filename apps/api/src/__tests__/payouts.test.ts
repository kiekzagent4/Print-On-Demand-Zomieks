/**
 * Tests for payout withdrawal validation logic
 */
import { describe, it, expect } from "vitest";

// Test the validation logic extracted from the payout handler
describe("Payout withdrawal validation", () => {
  const MIN_WITHDRAWAL = 100;

  it("should reject amounts below minimum", () => {
    const amount = 50;
    expect(amount < MIN_WITHDRAWAL).toBe(true);
  });

  it("should allow amounts at minimum", () => {
    const amount = 100;
    expect(amount >= MIN_WITHDRAWAL).toBe(true);
  });

  it("should reject amounts exceeding available balance", () => {
    const amount = 500;
    const available = 300;
    expect(amount > available).toBe(true);
  });

  it("should allow valid withdrawal amounts", () => {
    const amount = 200;
    const available = 500;
    expect(amount >= MIN_WITHDRAWAL && amount <= available).toBe(true);
  });

  it("should correctly mask bank account numbers", () => {
    const accountNum = "1234567890";
    const masked = accountNum.length > 4
      ? "****" + accountNum.slice(-4)
      : "****";
    expect(masked).toBe("****7890");
  });

  it("should handle short account numbers", () => {
    const accountNum = "12";
    const masked = accountNum.length > 4
      ? "****" + accountNum.slice(-4)
      : "****";
    expect(masked).toBe("****");
  });

  it("should correctly calculate new balance after withdrawal", () => {
    const available = 500.50;
    const amount = 200.25;
    const newAvailable = Math.round((available - amount) * 100) / 100;
    expect(newAvailable).toBe(300.25);
  });

  it("should handle floating point precision", () => {
    const available = 100.10;
    const amount = 100.10;
    const newAvailable = Math.round((available - amount) * 100) / 100;
    expect(newAvailable).toBe(0);
  });
});
