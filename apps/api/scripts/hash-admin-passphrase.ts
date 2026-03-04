/**
 * Hash the seeded admin passphrase and update admin_users.passphrase_hash
 *
 * Usage (from apps/api):
 *   npx wrangler d1 execute zomieks-pod --local --command "SELECT id, passphrase_hash FROM admin_users"
 *   npx tsx scripts/hash-admin-passphrase.ts
 *
 * This reads the current plaintext passphrase, hashes it with PBKDF2, and
 * writes a SQL file you can execute via wrangler d1 execute.
 */

const PBKDF2_ITERATIONS = 100_000;
const SALT_LENGTH = 16;
const KEY_LENGTH = 32;

function buf2hex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    KEY_LENGTH * 8
  );
  return `pbkdf2:${PBKDF2_ITERATIONS}:${buf2hex(
    salt.buffer as ArrayBuffer
  )}:${buf2hex(derivedBits)}`;
}

async function main() {
  const passphrase = "zomieks-admin-2026";
  const hash = await hashPassword(passphrase);

  const sql = `UPDATE admin_users SET passphrase_hash = '${hash}', passphrase = NULL WHERE email = 'admin@zomieks.co.za';`;

  console.log("Generated SQL to hash admin passphrase:");
  console.log(sql);
  console.log("\nRun with:");
  console.log(
    `  npx wrangler d1 execute zomieks-pod --local --command "${sql}"`
  );
}

main();
