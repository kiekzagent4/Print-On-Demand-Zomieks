// @vitest-environment jsdom

import React from "react";
import { MemoryRouter } from "react-router-dom";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  PdpTrustRow,
  PdpWhyBuyCard,
  PdpSellerCard,
  PdpDetailsAccordion,
} from "../pages/public/PdpPersuasionBlocks";
import { ToastProvider } from "../components/Toast";

/* ------------------------------------------------------------------ *
 * Persuasion blocks pin down copy that drives conversion. If a future *
 * refactor silently drops "14-day refund" or "Secure OZOW checkout",  *
 * these tests fail loudly and force a conversation about the change. *
 * ------------------------------------------------------------------ */

function renderWithRouter(node: React.ReactNode) {
  return render(
    <MemoryRouter>
      <ToastProvider>{node}</ToastProvider>
    </MemoryRouter>,
  );
}

describe("PdpTrustRow", () => {
  it("renders the three trust signals required by the conversion spec", () => {
    renderWithRouter(<PdpTrustRow />);
    expect(screen.getByText(/Secure OZOW checkout/i)).toBeTruthy();
    expect(screen.getByText(/Nationwide delivery/i)).toBeTruthy();
    expect(screen.getByText(/14-day refund policy/i)).toBeTruthy();
  });
});

describe("PdpWhyBuyCard", () => {
  it("renders the three POD value-prop reasons", () => {
    renderWithRouter(<PdpWhyBuyCard />);
    expect(screen.getByText(/Why buy this/i)).toBeTruthy();
    expect(screen.getByText(/Printed on demand/i)).toBeTruthy();
    expect(screen.getByText(/High-quality print/i)).toBeTruthy();
    /* "designed by an indie creator" — the parasocial trust pitch
       that matters for Zomieks's indie-creator positioning. */
    expect(screen.getByText(/Designed by an indie creator/i)).toBeTruthy();
  });
});

describe("PdpSellerCard", () => {
  it("links to the store and renders a Visit Store CTA", () => {
    renderWithRouter(
      <PdpSellerCard
        storeSlug="fresh-prints-sa"
        storeName="Fresh Prints SA"
        tagline="Custom tees with attitude"
        accentColor="#7c3aed"
      />,
    );

    expect(screen.getByText("Fresh Prints SA")).toBeTruthy();
    expect(screen.getByText(/Custom tees with attitude/)).toBeTruthy();
    const visitLink = screen.getByRole("link", { name: /Visit store/i });
    expect(visitLink.getAttribute("href")).toBe("/store/fresh-prints-sa");
  });

  it("falls back to a default bio when tagline is empty", () => {
    renderWithRouter(
      <PdpSellerCard
        storeSlug="test"
        storeName="Test Store"
        tagline={null}
      />,
    );
    /* Empty/null tagline falls back to a generic "independent creator"
       line so the card never looks unfinished. */
    expect(screen.getByText(/independent South African creator/i)).toBeTruthy();
  });
});

describe("PdpDetailsAccordion", () => {
  it("renders all four detail sections as toggle buttons", () => {
    renderWithRouter(<PdpDetailsAccordion />);
    /* Each title must appear as a clickable accordion header. The
       titles are the exact copy buyers will use to find the info
       they need, so they're pinned here. */
    expect(screen.getByRole("button", { name: /Materials & care/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Fit & sizing/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Shipping/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Returns & refunds/i })).toBeTruthy();
  });

  it("opens materials by default and toggles to refund when clicked", () => {
    renderWithRouter(<PdpDetailsAccordion />);
    /* Materials opens first — it's the most-asked question on POD
       stores. The copy mentions "ring-spun cotton" so pin that line. */
    expect(screen.getByText(/ring-spun cotton/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Returns & refunds/i }));
    /* Clicking Refund should reveal the 14-day promise. The "14 days"
       phrase is the whole pitch of the refund policy, so pin it. */
    expect(screen.getByText(/14 days/i)).toBeTruthy();
  });
});
