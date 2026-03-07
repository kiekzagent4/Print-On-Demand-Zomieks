/**
 * Unit tests for ProtectedRoute component
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import React from "react";

// We need to mock the AuthContext
vi.mock("../context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

import { useAuth } from "../context/AuthContext";
import { ProtectedRoute } from "../components/ProtectedRoute";

const mockedUseAuth = vi.mocked(useAuth);

function renderWithRouter(
  authState: ReturnType<typeof useAuth>,
  initialEntry: string = "/protected",
  allowedRoles?: string[],
) {
  mockedUseAuth.mockReturnValue(authState);

  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/login" element={<div>Login Page</div>} />
        <Route path="/admin/login" element={<div>Admin Login</div>} />
        <Route path="/dashboard" element={<div>Dashboard Fallback</div>} />
        <Route
          element={
            <ProtectedRoute
              loginPath="/login"
              allowedRoles={allowedRoles as any}
              fallbackPath="/dashboard"
            />
          }
        >
          <Route path="/protected" element={<div>Protected Content</div>} />
          <Route path="/admin" element={<div>Admin Content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe("ProtectedRoute", () => {
  it("should show loading spinner while auth is loading", () => {
    renderWithRouter({
      user: null,
      loading: true,
      login: vi.fn(),
      register: vi.fn(),
      adminLogin: vi.fn(),
      logout: vi.fn(),
    });

    // When loading, it should not show protected content
    expect(screen.queryByText("Protected Content")).not.toBeInTheDocument();
  });

  it("should redirect to login when user is not authenticated", () => {
    renderWithRouter({
      user: null,
      loading: false,
      login: vi.fn(),
      register: vi.fn(),
      adminLogin: vi.fn(),
      logout: vi.fn(),
    });

    expect(screen.getByText("Login Page")).toBeInTheDocument();
    expect(screen.queryByText("Protected Content")).not.toBeInTheDocument();
  });

  it("should render outlet when user is authenticated with no role restriction", () => {
    renderWithRouter({
      user: { id: "user-1", role: "seller", email: "test@test.com", name: "Test" },
      loading: false,
      login: vi.fn(),
      register: vi.fn(),
      adminLogin: vi.fn(),
      logout: vi.fn(),
    });

    expect(screen.getByText("Protected Content")).toBeInTheDocument();
  });

  it("should allow access when user role matches allowed roles", () => {
    renderWithRouter(
      {
        user: { id: "admin-1", role: "admin", email: "admin@test.com", name: "Admin" },
        loading: false,
        login: vi.fn(),
        register: vi.fn(),
        adminLogin: vi.fn(),
        logout: vi.fn(),
      },
      "/admin",
      ["admin"],
    );

    expect(screen.getByText("Admin Content")).toBeInTheDocument();
  });

  it("should redirect to fallback when user role is not allowed", () => {
    renderWithRouter(
      {
        user: { id: "user-1", role: "buyer", email: "user@test.com", name: "User" },
        loading: false,
        login: vi.fn(),
        register: vi.fn(),
        adminLogin: vi.fn(),
        logout: vi.fn(),
      },
      "/protected",
      ["admin"],
    );

    expect(screen.getByText("Dashboard Fallback")).toBeInTheDocument();
    expect(screen.queryByText("Protected Content")).not.toBeInTheDocument();
  });
});
