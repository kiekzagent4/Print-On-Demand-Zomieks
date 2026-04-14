// @vitest-environment jsdom

import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PdpGallery } from "../pages/public/PdpGallery";

/* Mock MockupPreview — the real component draws to a canvas which
 * needs assets we don't have in jsdom. A simple data-attributed div
 * lets us assert presence + prop passthrough without rendering the
 * actual composition. */
vi.mock("@zomieks/design-tool", () => ({
  MockupPreview: ({
    designImageUrl,
    tshirtColor,
    width,
  }: {
    designImageUrl: string | null;
    tshirtColor: string;
    width: number;
  }) => (
    <div
      data-testid="mockup-preview"
      data-design={designImageUrl ?? ""}
      data-tshirt={tshirtColor}
      data-width={width}
    />
  ),
}));

const baseProps = {
  tshirtColor: "#000000",
  accent: "#7c3aed",
  safezones: null,
  onRequestZoom: () => {},
};

describe("PdpGallery", () => {
  it("shows both front and back thumbnails when both designs exist", () => {
    const onViewSideChange = vi.fn();
    render(
      <PdpGallery
        {...baseProps}
        designFrontUrl="/front.png"
        designBackUrl="/back.png"
        mockupFrontUrl={null}
        mockupBackUrl={null}
        viewSide="front"
        onViewSideChange={onViewSideChange}
      />,
    );

    /* Two thumbnails — one per view. The thumbnail labels double as
       the tab's accessible name (they render inside the <button>),
       so we can query by role. */
    const frontThumb = screen.getByRole("tab", { name: /Front/i });
    const backThumb = screen.getByRole("tab", { name: /Back/i });
    expect(frontThumb).toBeTruthy();
    expect(backThumb).toBeTruthy();

    /* Only the front thumb should be aria-selected on first render. */
    expect(frontThumb.getAttribute("aria-selected")).toBe("true");
    expect(backThumb.getAttribute("aria-selected")).toBe("false");

    fireEvent.click(backThumb);
    expect(onViewSideChange).toHaveBeenCalledWith("back");
  });

  it("collapses to a single thumbnail gracefully when only a front design exists", () => {
    /* Spec requirement: "If only 1 image exists, still present it
       beautifully." The single thumb + hero layout is what satisfies
       that — pinning it here so a future change can't silently hide
       the thumb row on single-view products. */
    render(
      <PdpGallery
        {...baseProps}
        designFrontUrl="/front.png"
        designBackUrl={null}
        mockupFrontUrl={null}
        mockupBackUrl={null}
        viewSide="front"
        onViewSideChange={() => {}}
      />,
    );

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(1);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    /* And no front/back toggle pill over the hero — it only shows
       when there's a back view to switch to. */
    expect(screen.queryByRole("button", { name: /Back/i })).toBeNull();
  });

  it("fires onRequestZoom with the best-available source when the hero is clicked", () => {
    /* mockupFrontUrl beats designFrontUrl because the rendered mockup
       is higher quality. The gallery picks the former. */
    const onRequestZoom = vi.fn();
    render(
      <PdpGallery
        {...baseProps}
        designFrontUrl="/front-design.png"
        designBackUrl={null}
        mockupFrontUrl="/front-mockup.jpg"
        mockupBackUrl={null}
        viewSide="front"
        onViewSideChange={() => {}}
        onRequestZoom={onRequestZoom}
      />,
    );

    /* The hero tile doesn't have a role of its own — grab it via the
       MockupPreview's rendered wrapper ancestor. Click bubbles up. */
    const mockup = screen.getAllByTestId("mockup-preview")[0];
    fireEvent.click(mockup);
    expect(onRequestZoom).toHaveBeenCalledWith("/front-mockup.jpg");
  });
});
