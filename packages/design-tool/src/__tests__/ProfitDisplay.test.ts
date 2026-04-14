// @vitest-environment jsdom

import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProfitDisplay, computeProfitBreakdown } from "../components/ProfitDisplay";

/* ------------------------------------------------------------------ *
 * computeProfitBreakdown — pure math.                                  *
 * This function is the single source of truth for pricing across the  *
 * design tool, onboarding wizard, and ProductsPage row editor.        *
 * Drifting the formula (even slightly) breaks seller trust, so pin    *
 * the exact outputs here.                                              *
 * ------------------------------------------------------------------ */
describe("computeProfitBreakdown", () => {
  it("computes the standard 15% fee case", () => {
    const b = computeProfitBreakdown(180, 120, 15);
    expect(b.basePrice).toBe(180);
    expect(b.sellingPrice).toBe(300);
    expect(b.platformFee).toBe(18); // 15% of 120
    expect(b.profit).toBe(102);     // 120 - 18
  });

  it("defaults platform fee to 15% when not passed", () => {
    const b = computeProfitBreakdown(100, 100);
    expect(b.platformFee).toBe(15);
    expect(b.profit).toBe(85);
  });

  it("honours a custom platform fee (Pro plan 10%)", () => {
    const b = computeProfitBreakdown(180, 120, 10);
    expect(b.platformFee).toBe(12);
    expect(b.profit).toBe(108);
  });

  it("clamps negative markup to zero profit (never shows a negative)", () => {
    /* A UI that lets a seller type -50 in the markup field should not
       show "Your profit: R-50". Clamp at zero and let the markup input
       do its own validation. */
    const b = computeProfitBreakdown(180, -50, 15);
    expect(b.profit).toBe(0);
    expect(b.platformFee).toBe(0);
  });

  it("handles zero markup without blowing up", () => {
    const b = computeProfitBreakdown(180, 0, 15);
    expect(b.sellingPrice).toBe(180);
    expect(b.platformFee).toBe(0);
    expect(b.profit).toBe(0);
  });
});

/* ------------------------------------------------------------------ *
 * ProfitDisplay — renders the four labelled rows.                      *
 * ------------------------------------------------------------------ */
describe("ProfitDisplay component", () => {
  it("renders the four pricing rows with correct values", () => {
    render(
      React.createElement(ProfitDisplay, {
        basePrice: 180,
        markup: 120,
        platformFeePercent: 15,
      }),
    );

    /* Every seller-facing surface that uses ProfitDisplay should show
       these four labels — they're pinned in the test so a future redesign
       that drops a row (e.g. hiding the platform fee) fails loudly. */
    expect(screen.getByText("Base cost")).toBeTruthy();
    expect(screen.getByText("Selling price")).toBeTruthy();
    expect(screen.getByText(/Platform fee/i)).toBeTruthy();
    expect(screen.getByText("Your profit")).toBeTruthy();

    // Numbers themselves — profit is R102 when markup=120 @ 15%.
    expect(screen.getByLabelText(/Your profit R102/)).toBeTruthy();
  });

  it("reflects a changed markup in the selling-price and profit rows", () => {
    const { rerender } = render(
      React.createElement(ProfitDisplay, {
        basePrice: 180,
        markup: 120,
        platformFeePercent: 15,
      }),
    );

    // Bump markup to 200 — profit should become R170 (200 - 30).
    rerender(
      React.createElement(ProfitDisplay, {
        basePrice: 180,
        markup: 200,
        platformFeePercent: 15,
      }),
    );

    expect(screen.getByLabelText(/Your profit R170/)).toBeTruthy();
  });
});
