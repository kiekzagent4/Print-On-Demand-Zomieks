/* @vitest-environment jsdom */
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";

const wrap = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("<EmptyState>", () => {
  it("renders icon, title, description on the default variant", () => {
    wrap(
      <EmptyState
        icon="📦"
        title="No products yet"
        description="Create your first design to start selling."
      />,
    );
    expect(screen.getByText("📦")).toBeTruthy();
    expect(screen.getByText("No products yet")).toBeTruthy();
    expect(screen.getByText("Create your first design to start selling.")).toBeTruthy();
  });

  it("renders a route CTA as a Link", () => {
    wrap(
      <EmptyState
        title="No products"
        cta={{ label: "Create one", to: "/dashboard/products/design" }}
      />,
    );
    const link = screen.getByText("Create one") as HTMLAnchorElement;
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBe("/dashboard/products/design");
  });

  it("renders an onClick CTA as a button and fires the handler", () => {
    const handler = vi.fn();
    wrap(
      <EmptyState
        title="No widgets"
        cta={{ label: "Refresh", onClick: handler }}
      />,
    );
    const btn = screen.getByText("Refresh");
    expect(btn.tagName).toBe("BUTTON");
    fireEvent.click(btn);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("supports both primary and secondary CTAs side-by-side", () => {
    wrap(
      <EmptyState
        title="Nothing here yet"
        cta={{ label: "Primary action", to: "/a" }}
        secondaryCta={{ label: "Secondary", to: "/b" }}
      />,
    );
    expect(screen.getByText("Primary action")).toBeTruthy();
    expect(screen.getByText("Secondary")).toBeTruthy();
  });

  it("renders the inline variant with a trailing arrow on the link CTA", () => {
    wrap(
      <EmptyState
        variant="inline"
        title="Nothing to show."
        cta={{ label: "Learn more", to: "/help" }}
      />,
    );
    expect(screen.getByText("Nothing to show.")).toBeTruthy();
    /* The inline link variant appends " →" to the label. */
    expect(screen.getByText(/Learn more\s+→/)).toBeTruthy();
  });

  it("falls back to the default 📭 icon when none is provided", () => {
    wrap(<EmptyState title="Empty" />);
    expect(screen.getByText("📭")).toBeTruthy();
  });
});
