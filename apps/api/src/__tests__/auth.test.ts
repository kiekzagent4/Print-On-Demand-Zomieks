/**
 * Unit tests for auth.ts — getUserContext, requireRole
 */
import { describe, it, expect, vi } from "vitest";

// We test the pure logic of getUserContext and requireRole by
// mocking the Hono context object.

describe("getUserContext", () => {
  it("should return user from context", async () => {
    // Dynamic import to avoid issues with Hono types
    const { getUserContext } = await import("../auth");

    const mockContext = {
      get: vi.fn().mockReturnValue({
        id: "user-123",
        role: "seller",
        email: "test@test.com",
      }),
    } as any;

    const user = getUserContext(mockContext);
    expect(user.id).toBe("user-123");
    expect(user.role).toBe("seller");
    expect(user.email).toBe("test@test.com");
  });

  it("should return guest user when no user in context", async () => {
    const { getUserContext } = await import("../auth");

    const mockContext = {
      get: vi.fn().mockReturnValue(undefined),
    } as any;

    const user = getUserContext(mockContext);
    expect(user.id).toBe("guest-user");
    expect(user.role).toBe("buyer");
  });
});

describe("requireRole", () => {
  it("should return null when user has allowed role", async () => {
    const { requireRole } = await import("../auth");

    const mockContext = {
      get: vi.fn().mockReturnValue({
        id: "user-123",
        role: "seller",
      }),
      json: vi.fn().mockReturnValue("error-response"),
    } as any;

    const result = requireRole(mockContext, ["seller", "admin"]);
    expect(result).toBeNull();
  });

  it("should return 403 response when user has disallowed role", async () => {
    const { requireRole } = await import("../auth");

    const mockContext = {
      get: vi.fn().mockReturnValue({
        id: "user-123",
        role: "buyer",
      }),
      json: vi.fn().mockReturnValue("forbidden-response"),
    } as any;

    const result = requireRole(mockContext, ["seller", "admin"]);
    expect(result).toBe("forbidden-response");
    expect(mockContext.json).toHaveBeenCalledWith(
      { error: "Forbidden for current role.", currentRole: "buyer", requiredRoles: ["seller", "admin"] },
      403
    );
  });

  it("should handle guest user (buyer role)", async () => {
    const { requireRole } = await import("../auth");

    const mockContext = {
      get: vi.fn().mockReturnValue({
        id: "guest-user",
        role: "buyer",
      }),
      json: vi.fn().mockReturnValue("forbidden-response"),
    } as any;

    // Guest should be allowed for buyer endpoints
    const resultBuyer = requireRole(mockContext, ["buyer"]);
    expect(resultBuyer).toBeNull();

    // Guest should NOT be allowed for seller endpoints
    const resultSeller = requireRole(mockContext, ["seller"]);
    expect(resultSeller).toBe("forbidden-response");
  });

  it("should allow admin for all role-restricted endpoints", async () => {
    const { requireRole } = await import("../auth");

    const mockContext = {
      get: vi.fn().mockReturnValue({
        id: "admin-1",
        role: "admin",
      }),
      json: vi.fn(),
    } as any;

    expect(requireRole(mockContext, ["admin"])).toBeNull();
    expect(requireRole(mockContext, ["seller", "admin"])).toBeNull();
  });
});

describe("UserRole type", () => {
  it("should support buyer, seller, admin roles", async () => {
    const { getUserContext } = await import("../auth");

    for (const role of ["buyer", "seller", "admin"]) {
      const mockContext = {
        get: vi.fn().mockReturnValue({ id: "u1", role }),
      } as any;
      const user = getUserContext(mockContext);
      expect(user.role).toBe(role);
    }
  });
});
