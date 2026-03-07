/**
 * Integration-style tests for the AuthContext module
 * Tests the utility functions that can be tested without full React rendering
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

  it("should render children", () => {
    render(
      <AuthProvider>
        <div data-testid="child">Hello</div>
      </AuthProvider>
    );
    expect(screen.getByTestId("child")).toBeInTheDocument();
  });

  it("should start with loading state and no user when no stored data", async () => {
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

  it("should hydrate user from localStorage", async () => {
    const storedUser = {
      id: "user-1",
      email: "test@test.com",
      role: "seller",
      name: "Test User",
    };
    localStorage.setItem("zomieks_auth", JSON.stringify(storedUser));

    // Mock fetch to simulate session validation success
    global.fetch = vi.fn().mockResolvedValue({ ok: true });

    render(
      <AuthProvider>
        <AuthTester />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });
    // User should be loaded (but no token, so no validation request)
    // Actually since there's no token, the effect ends early
    const userText = screen.getByTestId("user").textContent;
    expect(userText).toContain("test@test.com");
  });

  it("should clear user on logout", async () => {
    const storedUser = {
      id: "user-1",
      email: "test@test.com",
      role: "seller",
      name: "Test User",
    };
    localStorage.setItem("zomieks_auth", JSON.stringify(storedUser));

    render(
      <AuthProvider>
        <AuthTester />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });

    act(() => {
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

  it("should return empty headers when no token stored", () => {
    const headers = getAuthHeaders();
    expect(headers).toEqual({});
  });

  it("should return Bearer token header when token exists", () => {
    localStorage.setItem("zomieks_token", "test-jwt-token");
    const headers = getAuthHeaders();
    expect(headers).toEqual({
      Authorization: "Bearer test-jwt-token",
    });
  });

  it("should accept user parameter for API compatibility (param is unused, reads from localStorage)", () => {
    localStorage.setItem("zomieks_token", "jwt-123");
    const headers = getAuthHeaders(null);
    expect(headers).toEqual({
      Authorization: "Bearer jwt-123",
    });
  });
});
