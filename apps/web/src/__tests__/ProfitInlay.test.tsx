/* @vitest-environment jsdom */
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProfitInlay, computeProfit } from "../components/ProfitInlay";

describe("computeProfit", () => {
  it("computes platform fee as 15 % of MARKUP (not sale price)", () => {
    /* This is the canonical formula across the app — landing copy,
       FAQ, onboarding pricing step. The bug we fixed in S1: some
       surfaces had been computing 15 % of sale price, which pulled
       the seller's take down. Locking it in with a test. */
    const { salePrice, fee, youKeep } = computeProfit(180, 200, 0.15);
    expect(salePrice).toBe(380);
    expect(fee).toBe(30);     // 15 % of 200 markup, not 15 % of 380
    expect(youKeep).toBe(170);
  });

  it("respects a custom feeRate (Pro plan = 10 %)", () => {
    const { fee, youKeep } = computeProfit(180, 200, 0.10);
    expect(fee).toBe(20);
    expect(youKeep).toBe(180);
  });

  it("never returns a negative take when fee exceeds markup", () => {
    /* Defensive: if the platform fee somehow swallows the markup
       (admin misconfiguration with a >100 % rate), `youKeep` clamps
       at zero rather than going negative — a negative number on a
       "you earn" pill would be worse than just showing R0. */
    const { youKeep } = computeProfit(100, 5, 1.5);
    expect(youKeep).toBe(0);
  });

  it("rounds fee to 2 decimal places for currency display", () => {
    const { fee } = computeProfit(180, 99, 0.15);
    /* 99 * 0.15 = 14.85 exact; the rounding helper guards against
       float drift on awkward markups (e.g. 100.33 * 0.15). */
    expect(fee).toBe(14.85);
  });
});

describe("<ProfitInlay>", () => {
  it("renders the compact pill variant by default", () => {
    render(<ProfitInlay basePrice={180} markup={200} />);
    expect(screen.getByText(/Earn R170\/sale/)).toBeTruthy();
  });

  it("renders the block variant with sale + take columns", () => {
    render(<ProfitInlay basePrice={180} markup={200} variant="block" />);
    expect(screen.getByText("Sale price")).toBeTruthy();
    expect(screen.getByText("R380")).toBeTruthy();
    expect(screen.getByText("You keep")).toBeTruthy();
    expect(screen.getByText("R170")).toBeTruthy();
  });

  it("renders the inline-text variant in a single sentence", () => {
    const { container } = render(
      <ProfitInlay basePrice={180} markup={200} variant="inline-text" />,
    );
    expect(container.textContent).toContain("Sell at R380");
    expect(container.textContent).toContain("You keep R170");
  });
});
