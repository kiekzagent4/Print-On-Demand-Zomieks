/**
 * Integration-style tests for the AuthContext module
 * Auth is now cookie-based (HttpOnly). The frontend hydrates from /auth/me.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import React from "react";

// Mock the api module
vi.mock("../lib/api", () => ({
  API_BASE: "http://localhost:8787",
}));

import { AuthProvider, useAuth, getAuthHeaders } from "../context/AuthContext";

// Helper component to interact with auth context
function AuthTester() {
  const { user, loading, logout } = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="user">{user ? JSON.stringify(user) : "null"}</span>
      <button onClick={logout}>Logout</button>
    </div>
  );
}

describe("AuthProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should render children", () => {
    // Mock /auth/me to return no user
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
    });

    render(
      <AuthProvider>
        <div data-testid="child">Hello</div>
      </AuthProvider>
    );
    expect(screen.getByTestId("child")).toBeInTheDocument();
  });

  it("should start with loading state and no user when no session", async () => {
    // Mock /auth/me to return no user (no cookie session)
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
    });

    render(
      <AuthProvider>
        <AuthTester />
      </AuthProvider>
    );

    // Wait for loading to become false
    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });
    expect(screen.getByTestId("user").textContent).toBe("null");
  });

  it("should hydrate user from /auth/me cookie session", async () => {
    const sessionUser = {
      id: "user-1",
      email: "test@test.com",
      role: "seller",
      name: "Test User",
    };

    // Mock /auth/me to return the user (valid cookie session)
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ user: sessionUser }),
    });

    render(
      <AuthProvider>
        <AuthTester />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });
    const userText = screen.getByTestId("user").textContent;
    expect(userText).toContain("test@test.com");
  });

  it("should clear user on logout", async () => {
    const sessionUser = {
      id: "user-1",
      email: "test@test.com",
      role: "seller",
      name: "Test User",
    };

    // First call: /auth/me returns user. Second call: /auth/logout succeeds.
    global.fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ user: sessionUser }),
      })
      .mockResolvedValueOnce({ ok: true });

    render(
      <AuthProvider>
        <AuthTester />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });
    expect(screen.getByTestId("user").textContent).toContain("test@test.com");

    // Set some legacy localStorage keys to verify they get cleared
    localStorage.setItem("zomieks_auth", "legacy");
    localStorage.setItem("zomieks_token", "legacy");

    await act(async () => {
      screen.getByText("Logout").click();
    });

    expect(screen.getByTestId("user").textContent).toBe("null");
    expect(localStorage.getItem("zomieks_auth")).toBeNull();
    expect(localStorage.getItem("zomieks_token")).toBeNull();
  });
});

describe("useAuth outside provider", () => {
  it("should throw when used outside AuthProvider", () => {
    function BadComponent() {
      useAuth();
      return null;
    }

    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<BadComponent />)).toThrow(
      "useAuth must be used within <AuthProvider>"
    );
    spy.mockRestore();
  });
});

describe("getAuthHeaders", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("should return empty headers (auth is now cookie-based)", () => {
    const headers = getAuthHeaders();
    expect(headers).toEqual({});
  });

  it("should return empty headers even with legacy token in localStorage", () => {
    localStorage.setItem("zomieks_token", "test-jwt-token");
    const headers = getAuthHeaders();
    expect(headers).toEqual({});
  });

  it("should accept user parameter for backward compatibility and still return empty headers", () => {
    localStorage.setItem("zomieks_token", "jwt-123");
    const headers = getAuthHeaders(null);
    expect(headers).toEqual({});
  });
});
