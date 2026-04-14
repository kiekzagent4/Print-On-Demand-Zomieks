import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { HTMLAttributes, ReactNode } from "react";
import type { AuthUser } from "../context/AuthContext";

vi.mock("../context/AuthContext", () => ({
  useAuth: vi.fn(),
  getToken: vi.fn(() => null),
  getAuthHeaders: vi.fn(() => ({})),
}));

vi.mock("../context/DashboardContext", () => ({
  useDashboard: vi.fn(() => ({
    planCode: "free",
    subscriptionStatus: null,
    currentPeriodEnd: null,
  })),
  DashboardProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
  motion: {
    div: ({ children, ...props }: HTMLAttributes<HTMLDivElement>) => (
      <div {...props}>{children}</div>
    ),
    span: ({ children, ...props }: HTMLAttributes<HTMLSpanElement>) => (
      <span {...props}>{children}</span>
    ),
  },
}));

// Mock window.matchMedia for mobile detection
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

import { useAuth } from "../context/AuthContext";
import { DashboardLayout } from "../layouts/DashboardLayout";

const mockedUseAuth = vi.mocked(useAuth);

function buildAuthState(user: AuthUser) {
  return {
    user,
    loading: false,
    login: vi.fn(),
    register: vi.fn(),
    adminLogin: vi.fn(),
    logout: vi.fn(),
  };
}

function renderLayout(user: AuthUser, initialEntry: string) {
  mockedUseAuth.mockReturnValue(buildAuthState(user));

  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route element={<DashboardLayout />}>
          <Route path="/dashboard" element={<div>Seller overview page</div>} />
          <Route path="/dashboard/products/design" element={<div>Design tool page</div>} />
          <Route path="/admin" element={<div>Admin home page</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("DashboardLayout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    /* The collapse-behaviour test toggles the sidebar into its
       collapsed state and persists that choice in localStorage, which
       then leaks into any subsequent test that relies on the sidebar
       rendering its text labels. Clear the key so each test starts with
       an expanded sidebar. */
    try { localStorage.removeItem("zomieks_sidebar_collapsed"); } catch { /* ignore */ }
  });

  it("renders seller navigation with plain svg icons and keeps the store shortcut", () => {
    const { container } = renderLayout(
      {
        id: "seller-1",
        role: "seller",
        email: "seller@example.com",
        name: "Seller Sam",
        storeSlug: "lulu-shop",
      },
      "/dashboard",
    );

    const overviewLink = screen.getByRole("link", { name: /overview/i });
    const storeLink = screen.getByRole("link", { name: /\/store\/lulu-shop/i });

    expect(screen.getByText("Creator workspace")).toBeInTheDocument();
    expect(overviewLink.querySelector("svg")).toBeInTheDocument();
    expect(overviewLink).not.toHaveTextContent("📊");
    expect(storeLink.querySelector("svg")).toBeInTheDocument();
    expect(container.querySelectorAll(".sidebar__link-icon svg").length).toBeGreaterThanOrEqual(7);
  });

  it("renders admin navigation with monochrome svg icons and preserves collapse behaviour", () => {
    renderLayout(
      {
        id: "admin-1",
        role: "admin",
        email: "admin@example.com",
        name: "Admin Ada",
      },
      "/admin",
    );

    const adminHomeLink = screen.getByRole("link", { name: /admin home/i });

    expect(screen.getByText("Admin console")).toBeInTheDocument();
    expect(adminHomeLink.querySelector("svg")).toBeInTheDocument();
    expect(adminHomeLink).not.toHaveTextContent("🛡️");

    fireEvent.click(screen.getByRole("button", { name: /collapse sidebar/i }));

    expect(screen.queryByText("Admin console")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /expand sidebar/i })).toBeInTheDocument();
  });

  it("groups seller nav into Primary / Growth / Business sections with Create Design above the list", () => {
    /* The sidebar refactor moved the seller nav from one flat list to
       three labelled sections (Primary / Growth / Business) and
       promoted the "Create Design" button above the nav. Pin the
       section labels + CTA ordering here so a future regression that
       flattens the nav again fails loudly instead of silently dropping
       the Growth / Business grouping. */
    const { container } = renderLayout(
      {
        id: "seller-1",
        role: "seller",
        email: "seller@example.com",
        name: "Seller Sam",
        storeSlug: "lulu-shop",
      },
      "/dashboard",
    );

    expect(screen.getByText("Primary")).toBeInTheDocument();
    expect(screen.getByText("Growth")).toBeInTheDocument();
    expect(screen.getByText("Business")).toBeInTheDocument();

    const createDesignLink = screen.getByRole("link", { name: /create design/i });
    const overviewLink = screen.getByRole("link", { name: /overview/i });
    /* Create Design must come before the first nav item in DOM order
       so eyes land on the CTA first. */
    expect(createDesignLink.compareDocumentPosition(overviewLink)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );

    /* Admin nav must NOT render section labels — only the seller nav
       is grouped. Confirm by checking admin layout doesn't show
       "Primary" / "Growth" / "Business". */
    expect(container.querySelector(".sidebar__nav")).toBeInTheDocument();
  });

  it("does not render the seller section labels on the admin sidebar", () => {
    renderLayout(
      {
        id: "admin-1",
        role: "admin",
        email: "admin@example.com",
        name: "Admin Ada",
      },
      "/admin",
    );

    /* Admin uses the flat Administration label, never the seller
       Primary/Growth/Business grouping. */
    expect(screen.getByText("Administration")).toBeInTheDocument();
    expect(screen.queryByText("Primary")).not.toBeInTheDocument();
    expect(screen.queryByText("Growth")).not.toBeInTheDocument();
    expect(screen.queryByText("Business")).not.toBeInTheDocument();
  });

  it("uses the full-bleed content container on the design tool route", () => {
    const { container } = renderLayout(
      {
        id: "seller-1",
        role: "seller",
        email: "seller@example.com",
        name: "Seller Sam",
        storeSlug: "lulu-shop",
      },
      "/dashboard/products/design",
    );

    const content = container.querySelector(".dashboard-content");
    expect(content).toHaveClass("dashboard-content--full-bleed");
    expect(screen.getByText("Design tool page")).toBeInTheDocument();
  });
});
