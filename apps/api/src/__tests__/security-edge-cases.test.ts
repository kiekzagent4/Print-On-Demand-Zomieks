/**
 * Unit tests for the security module — additional edge cases and security-focused tests
 */
import { describe, it, expect, vi } from "vitest";
import {
  hashPassword,
  verifyPassword,
  createJWT,
  verifyJWT,
  createRefreshToken,
  verifyRefreshToken,
  sanitizeInput,
  sanitizeText,
  isValidEmail,
  checkRateLimit,
} from "../security";

/* ------------------------------------------------------------------ */
/* Cross-cutting security concerns                                     */
/* ------------------------------------------------------------------ */

describe("Security edge cases", () => {
  describe("Password hashing resistance", () => {
    it("should produce hash with correct Argon2id format", async () => {
      const hash = await hashPassword("test123");
      // New format: argon2id:<PHC-encoded hash>
      // PHC: $argon2id$v=19$m=19456,t=2,p=1$<salt-b64>$<hash-b64>
      expect(hash.startsWith("argon2id:")).toBe(true);
      const phc = hash.slice("argon2id:".length);
      const segments = phc.split("$").filter(Boolean);
      // segments: ['argon2id', 'v=19', 'm=...,t=...,p=...', '<salt>', '<hash>']
      expect(segments[0]).toBe("argon2id");
      expect(segments[1]).toMatch(/^v=\d+$/);
      expect(segments[2]).toMatch(/^m=\d+,t=\d+,p=\d+$/);
      expect(segments[3].length).toBeGreaterThan(0); // salt (base64)
      expect(segments[4].length).toBeGreaterThan(0); // hash (base64)
    });

    it("should handle very long passwords", async () => {
      const longPassword = "a".repeat(10000);
      const hash = await hashPassword(longPassword);
      expect(await verifyPassword(longPassword, hash)).toBe(true);
      expect(await verifyPassword(longPassword + "b", hash)).toBe(false);
    });
  });

  describe("JWT token manipulation", () => {
    const secret = "secure-test-secret";

    it("should reject tampered payload", async () => {
      const token = await createJWT({ sub: "user-1", role: "buyer" }, secret);
      const parts = token.split(".");
      // Tamper with the payload
      const payloadBase64 = btoa(JSON.stringify({ sub: "admin-1", role: "admin", iat: 0, exp: 9999999999 }));
      const tampered = `${parts[0]}.${payloadBase64}.${parts[2]}`;
      expect(await verifyJWT(tampered, secret)).toBeNull();
    });

    it("should reject token with empty signature", async () => {
      const token = await createJWT({ sub: "user-1", role: "buyer" }, secret);
      const parts = token.split(".");
      const noSig = `${parts[0]}.${parts[1]}.`;
      expect(await verifyJWT(noSig, secret)).toBeNull();
    });

    it("should handle token with special characters in payload", async () => {
      const token = await createJWT({
        sub: "user-1",
        role: "seller",
        name: "José García <script>alert('xss')</script>",
        email: "josé@example.com",
      }, secret);
      const decoded = await verifyJWT(token, secret);
      expect(decoded).not.toBeNull();
      expect(decoded!.name).toContain("José García");
    });
  });

  describe("Refresh token isolation", () => {
    const secret = "refresh-test-secret";

    it("should not leak access token claims in refresh token", async () => {
      const refreshToken = await createRefreshToken({ sub: "user-1", role: "seller" }, secret);
      // The refresh token should only have sub, role, type, iat, exp
      const parts = refreshToken.split(".");
      const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
      expect(payload.email).toBeUndefined();
      expect(payload.name).toBeUndefined();
      expect(payload.storeSlug).toBeUndefined();
      expect(payload.type).toBe("refresh");
    });
  });
});

describe("Sanitization completeness", () => {
  it("should handle null-like inputs", () => {
    expect(sanitizeInput("null")).toBe("null");
    expect(sanitizeInput("undefined")).toBe("undefined");
  });

  it("should handle event handler injections", () => {
    // sanitizeInput escapes quotes, preventing attribute injection in HTML context
    const result = sanitizeInput('onload="alert(1)"');
    expect(result).toContain("&quot;");
    // The quotes are escaped, so the attribute value can't be parsed by HTML
    expect(result).toBe('onload=&quot;alert(1)&quot;');
  });

  it("should handle nested HTML tags (greedy regex strips outermost tags)", () => {
    // sanitizeText uses /<[^>]*>/g which strips tags greedily
    // Input: "<<b>nested</b>>" → strips "<b>" and "</b>" leaving "<nested>"
    // But actually: first match is "<b>", second match is "</b>", outer < and > remain
    // The < before <b> gets consumed with <b> match, leaving "nested>" 
    const result = sanitizeText("<<b>nested</b>>");
    expect(result).toBe("nested>");
  });

  it("should handle self-closing tags", () => {
    expect(sanitizeText('<img src="x" onerror="alert(1)"/>')).toBe("");
  });

  it("should handle JavaScript URLs", () => {
    const result = sanitizeInput("javascript:alert('xss')");
    // sanitizeInput escapes quotes and slashes
    expect(result).toContain("&#x27;"); // escaped quotes
    expect(result).toBe("javascript:alert(&#x27;xss&#x27;)");
  });
});

describe("Email validation edge cases", () => {
  it("should handle emails with multiple dots in domain", () => {
    expect(isValidEmail("user@sub.domain.co.za")).toBe(true);
  });

  it("should handle emails with plus addressing", () => {
    expect(isValidEmail("user+tag@gmail.com")).toBe(true);
  });

  it("should handle emails with dash in local part", () => {
    expect(isValidEmail("first-last@domain.com")).toBe(true);
  });

  it("should handle emails with underscore", () => {
    expect(isValidEmail("first_last@domain.com")).toBe(true);
  });

  it("should reject double @ signs", () => {
    expect(isValidEmail("user@@domain.com")).toBe(false);
  });

  it("should reject spaces in email", () => {
    expect(isValidEmail("user @domain.com")).toBe(false);
    expect(isValidEmail("user@ domain.com")).toBe(false);
    expect(isValidEmail("us er@domain.com")).toBe(false);
  });
});

describe("Rate limiter edge cases", () => {
  it("should handle maxRequests of 1", async () => {
    const key = `single-${Date.now()}-${Math.random()}`;
    expect(await checkRateLimit(key, 1, 60000)).toBe(true);
    expect(await checkRateLimit(key, 1, 60000)).toBe(false);
  });

  it("should handle maxRequests of 0", async () => {
    const key = `zero-${Date.now()}-${Math.random()}`;
    expect(await checkRateLimit(key, 0, 60000)).toBe(false);
  });
});
