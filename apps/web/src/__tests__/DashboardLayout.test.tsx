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
