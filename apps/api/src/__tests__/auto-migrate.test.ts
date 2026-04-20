/**
 * Unit tests for the admin-default-passphrase safety check in auto-migrate.
 *
 * The default seeded passphrase `zomieks-admin-2026` is published in the public
 * repo (migration 0007, README, tests). Any deployment that inherits the seed
 * is a plaintext-guess away from total compromise. checkAdminDefaultPassphrase
 * logs a SECURITY error whenever that default is still live.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { checkAdminDefaultPassphrase } from "../auto-migrate";
import { hashPassword } from "../security";

/**
 * Minimal D1Database stub. Only needs to satisfy the single query the check
 * issues: `SELECT id, email, passphrase_hash FROM admin_users WHERE id = 'admin-root'`.
 */
function makeDb(row: { id: string; email: string; passphrase_hash: string | null } | null) {
  return {
    prepare: () => ({
      first: async () => row,
    }),
  } as unknown as D1Database;
}

function makeDbThatThrows(err: Error) {
  return {
    prepare: () => ({
      first: async () => {
        throw err;
      },
    }),
  } as unknown as D1Database;
}

describe("checkAdminDefaultPassphrase", () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
    logSpy.mockRestore();
  });

  it("logs [SECURITY] when admin-root is still using the public default passphrase", async () => {
    const hash = await hashPassword("zomieks-admin-2026");
    const db = makeDb({
      id: "admin-root",
      email: "admin@zomieks.co.za",
      passphrase_hash: hash,
    });

    await checkAdminDefaultPassphrase(db);

    expect(errorSpy).toHaveBeenCalledTimes(1);
    const message = String(errorSpy.mock.calls[0]?.[0] ?? "");
    expect(message).toContain("[SECURITY]");
    expect(message).toContain("admin-root");
    expect(message).toContain("publicly-known default passphrase");
  });

  it("stays silent when admin-root has been rotated to a different passphrase", async () => {
    const hash = await hashPassword("some-strong-operator-chosen-passphrase-92ab");
    const db = makeDb({
      id: "admin-root",
      email: "admin@zomieks.co.za",
      passphrase_hash: hash,
    });

    await checkAdminDefaultPassphrase(db);

    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("stays silent when there is no admin-root row", async () => {
    const db = makeDb(null);

    await checkAdminDefaultPassphrase(db);

    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("stays silent when admin-root has no passphrase_hash yet", async () => {
    const db = makeDb({
      id: "admin-root",
      email: "admin@zomieks.co.za",
      passphrase_hash: null,
    });

    await checkAdminDefaultPassphrase(db);

    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("swallows DB errors (e.g. missing admin_users table on first boot)", async () => {
    const db = makeDbThatThrows(new Error("no such table: admin_users"));

    await expect(checkAdminDefaultPassphrase(db)).resolves.toBeUndefined();
    expect(errorSpy).not.toHaveBeenCalled();
    expect(logSpy).toHaveBeenCalled();
  });
});
