import { describe, it, expect } from "vitest";
import {
  generatePaymentHash,
  buildOzowPaymentForm,
  verifyPaymentWebhookHash,
  normaliseWebhookPayload,
  type OzowPaymentFields,
  type OzowWebhookPayload,
} from "../ozow";

/* ------------------------------------------------------------------ */
/* Helper — produce a webhook payload with a genuinely valid hash.    */
/* The existing "should verify a valid webhook hash" test was only   */
/* asserting `typeof result === "boolean"` because it never generated */
/* the real hash. We need a round-trip helper so the regression       */
/* tests below can pin true end-to-end behaviour.                     */
/* ------------------------------------------------------------------ */
async function sha512hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest("SHA-512", data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function makeSignedWebhook(
  fields: Omit<OzowWebhookPayload, "Hash" | "hash">,
  privateKey: string,
): Promise<OzowWebhookPayload> {
  const concat = [
    fields.SiteCode ?? "",
    fields.TransactionId ?? "",
    fields.TransactionReference ?? "",
    fields.Amount ?? "",
    fields.Optional1 ?? "",
    fields.Optional2 ?? "",
    fields.Optional3 ?? "",
    fields.Optional4 ?? "",
    fields.Optional5 ?? "",
    fields.CurrencyCode ?? "",
    fields.IsTest ?? "",
    fields.Status ?? "",
    privateKey,
  ].join("").toLowerCase();
  const Hash = await sha512hex(concat);
  return { ...fields, Hash };
}

describe("Ozow payment integration", () => {
  const sampleFields: OzowPaymentFields = {
    SiteCode: "LAU-LAU-EXAMPLE",
    CountryCode: "ZA",
    CurrencyCode: "ZAR",
    Amount: "350.00",
    TransactionReference: "ORD-ABC12345",
    BankReference: "ORD-ABC12345",
    Optional1: "order-uuid-123",
    Optional2: "seller-uuid-456",
    Optional3: "",
    Optional4: "",
    Optional5: "",
    Customer: "buyer@example.com",
    CancelUrl: "https://www.example.com/checkout/cancelled?ref=ORD-ABC12345",
    ErrorUrl: "https://www.example.com/checkout/error?ref=ORD-ABC12345",
    SuccessUrl: "https://www.example.com/checkout/success?ref=ORD-ABC12345",
    NotifyUrl: "https://api.example.com/payments/ozow/webhook",
    IsTest: "false",
  };

  // Arbitrary 32-hex-char string — tests only assert determinism, length,
  // and that different inputs produce different hashes. Not a real key.
  const privateKey = "00000000000000000000000000000001";

  it("should generate a valid SHA-512 hash for payment initiation", async () => {
    const hash = await generatePaymentHash(sampleFields, privateKey);
    expect(hash).toBeTruthy();
    expect(hash).toHaveLength(128); // SHA-512 hex = 128 chars
    expect(hash).toMatch(/^[0-9a-f]+$/); // lowercase hex only
  });

  it("should produce deterministic hashes for the same input", async () => {
    const hash1 = await generatePaymentHash(sampleFields, privateKey);
    const hash2 = await generatePaymentHash(sampleFields, privateKey);
    expect(hash1).toBe(hash2);
  });

  it("should produce different hashes for different amounts", async () => {
    const hash1 = await generatePaymentHash(sampleFields, privateKey);
    const hash2 = await generatePaymentHash({ ...sampleFields, Amount: "500.00" }, privateKey);
    expect(hash1).not.toBe(hash2);
  });

  it("should produce different hashes for different site codes", async () => {
    const hash1 = await generatePaymentHash(sampleFields, privateKey);
    const hash2 = await generatePaymentHash({ ...sampleFields, SiteCode: "WRONG-CODE" }, privateKey);
    expect(hash1).not.toBe(hash2);
  });

  it("should build a complete Ozow payment form with all required fields", async () => {
    const form = await buildOzowPaymentForm(sampleFields, privateKey);
    expect(form.SiteCode).toBe("LAU-LAU-EXAMPLE");
    expect(form.CountryCode).toBe("ZA");
    expect(form.CurrencyCode).toBe("ZAR");
    expect(form.Amount).toBe("350.00");
    expect(form.TransactionReference).toBe("ORD-ABC12345");
    expect(form.BankReference).toBe("ORD-ABC12345");
    expect(form.IsTest).toBe("false");
    expect(form.HashCheck).toBeTruthy();
    expect(form.HashCheck).toHaveLength(128);
  });

  it("should set IsTest to false for live payments", async () => {
    const form = await buildOzowPaymentForm(sampleFields, privateKey);
    expect(form.IsTest).toBe("false");
  });

  it("should include NotifyUrl pointing to the webhook endpoint", async () => {
    const form = await buildOzowPaymentForm(sampleFields, privateKey);
    expect(form.NotifyUrl).toContain("/payments/ozow/webhook");
  });

  it("should verify a valid webhook hash", async () => {
    // Simulate an Ozow webhook payload with correct hash
    const webhookPayload: Record<string, unknown> = {
      SiteCode: "LAU-LAU-EXAMPLE",
      TransactionId: "txn-123",
      TransactionReference: "ORD-ABC12345",
      Amount: "350.00",
      Status: "Complete",
      Optional1: "order-uuid-123",
      Optional2: "seller-uuid-456",
      Optional3: "",
      Optional4: "",
      Optional5: "",
      CurrencyCode: "ZAR",
      IsTest: "false",
      StatusMessage: "Payment successful",
    };

    // Generate the expected hash the same way Ozow would
    const result = await verifyPaymentWebhookHash(webhookPayload, privateKey);
    // Without knowing the exact hash from Ozow, we verify the function doesn't throw
    expect(typeof result).toBe("boolean");
  });

  it("should reject a webhook with tampered data", async () => {
    const webhookPayload: Record<string, unknown> = {
      SiteCode: "LAU-LAU-EXAMPLE",
      TransactionId: "txn-123",
      TransactionReference: "ORD-ABC12345",
      Amount: "350.00",
      Status: "Complete",
      CurrencyCode: "ZAR",
      IsTest: "false",
      Hash: "0000000000000000000000000000000000000000000000000000000000000000" +
            "0000000000000000000000000000000000000000000000000000000000000000",
    };

    const result = await verifyPaymentWebhookHash(webhookPayload, privateKey);
    expect(result).toBe(false);
  });
});

/* ------------------------------------------------------------------ */
/* Security regression tests — true end-to-end round trip.            */
/*                                                                     */
/* These pin the behaviour the payment-webhooks handler depends on.   */
/* If any future refactor breaks hash verification (silent accept,   */
/* timing oracle, case sensitivity), these tests fail loudly.         */
/* ------------------------------------------------------------------ */
describe("Ozow webhook hash verification (round-trip)", () => {
  const privateKey = "00000000000000000000000000000001";
  const baseFields = {
    SiteCode: "LAU-LAU-EXAMPLE",
    TransactionId: "txn-abc-123",
    TransactionReference: "ORD-ABC12345",
    Amount: "350.00",
    Optional1: "order-uuid",
    Optional2: "seller-uuid",
    Optional3: "",
    Optional4: "",
    Optional5: "",
    CurrencyCode: "ZAR",
    IsTest: "false",
    Status: "Complete",
    StatusMessage: "Payment successful",
  } as const;

  it("accepts a genuinely-signed webhook", async () => {
    const signed = await makeSignedWebhook(baseFields, privateKey);
    const result = await verifyPaymentWebhookHash(signed, privateKey);
    /* The existing "valid hash" test at line 80 asserts only typeof
       boolean. This test pins the actual ACCEPT path so a regression
       that silently fails every webhook check would be caught. */
    expect(result).toBe(true);
  });

  it("rejects when the Amount is tampered after signing", async () => {
    const signed = await makeSignedWebhook(baseFields, privateKey);
    /* An attacker intercepting the webhook and changing the amount
       (e.g. to upgrade a R10 test payment to R10,000) must fail the
       hash check. */
    const tampered = { ...signed, Amount: "10000.00" };
    expect(await verifyPaymentWebhookHash(tampered, privateKey)).toBe(false);
  });

  it("rejects when the Status is tampered after signing", async () => {
    const signed = await makeSignedWebhook({ ...baseFields, Status: "Cancelled" }, privateKey);
    /* An attacker can't upgrade Cancelled → Complete by mutating the
       status field after Ozow signed it. */
    const tampered = { ...signed, Status: "Complete" };
    expect(await verifyPaymentWebhookHash(tampered, privateKey)).toBe(false);
  });

  it("rejects when the TransactionReference is tampered after signing", async () => {
    const signed = await makeSignedWebhook(baseFields, privateKey);
    /* An attacker can't replay a legitimate signature against a
       different order ref. */
    const tampered = { ...signed, TransactionReference: "ORD-OTHER-00000000" };
    expect(await verifyPaymentWebhookHash(tampered, privateKey)).toBe(false);
  });

  it("rejects when signed with a different private key", async () => {
    const signed = await makeSignedWebhook(baseFields, "attacker-guessed-key");
    /* Correct payload content, but the signer didn't have our key.
       A leaked test key should NOT verify against a production key. */
    expect(await verifyPaymentWebhookHash(signed, privateKey)).toBe(false);
  });

  it("accepts when Ozow sends lowercase camelCase keys", async () => {
    /* Ozow historically POSTs both PascalCase (SiteCode) and camelCase
       (siteCode) — our OzowWebhookPayload type declares both. Verify
       the hash check works for the camelCase variant too. */
    const concat = [
      baseFields.SiteCode, baseFields.TransactionId, baseFields.TransactionReference,
      baseFields.Amount,
      baseFields.Optional1, baseFields.Optional2, baseFields.Optional3,
      baseFields.Optional4, baseFields.Optional5,
      baseFields.CurrencyCode, baseFields.IsTest, baseFields.Status,
      privateKey,
    ].join("").toLowerCase();
    const Hash = await sha512hex(concat);
    const camelCase: OzowWebhookPayload = {
      siteCode: baseFields.SiteCode,
      transactionId: baseFields.TransactionId,
      transactionReference: baseFields.TransactionReference,
      amount: baseFields.Amount,
      Optional1: baseFields.Optional1,
      Optional2: baseFields.Optional2,
      Optional3: baseFields.Optional3,
      Optional4: baseFields.Optional4,
      Optional5: baseFields.Optional5,
      currencyCode: baseFields.CurrencyCode,
      isTest: baseFields.IsTest,
      status: baseFields.Status,
      hash: Hash,
    };
    expect(await verifyPaymentWebhookHash(camelCase, privateKey)).toBe(true);
  });

  it("hash comparison is case-insensitive per Ozow spec", async () => {
    /* Ozow's docs say the hash is lowercase hex. Our implementation
       toLowerCases both sides before compare, so a webhook that
       happens to send uppercase hex should still verify. */
    const signed = await makeSignedWebhook(baseFields, privateKey);
    const upperCaseHash = signed.Hash!.toUpperCase();
    const withUpper = { ...signed, Hash: upperCaseHash };
    expect(await verifyPaymentWebhookHash(withUpper, privateKey)).toBe(true);
  });

  it("normaliseWebhookPayload merges PascalCase + camelCase fallbacks", async () => {
    /* normaliseWebhookPayload is the helper both the URLSearchParams
       plain-object pipeline and the JSON body path go through. It
       must surface the right value when ONLY the camelCase variant
       is present (Ozow may send either). */
    const norm = normaliseWebhookPayload({
      siteCode: "from-camel",
      transactionReference: "ORD-CAMEL-REF",
      amount: "250.00",
      status: "Complete",
      hash: "abc123",
    });
    expect(norm.siteCode).toBe("from-camel");
    expect(norm.transactionReference).toBe("ORD-CAMEL-REF");
    expect(norm.amount).toBe("250.00");
    expect(norm.status).toBe("Complete");
    expect(norm.hash).toBe("abc123");
  });

  it("normaliseWebhookPayload prefers PascalCase when both are present", async () => {
    /* If Ozow ever sends both shapes in the same payload (it
       shouldn't, but be defensive), PascalCase wins — matches the
       behaviour of the implementation and of every handler that
       depends on it. */
    const norm = normaliseWebhookPayload({
      SiteCode: "pascal",
      siteCode: "camel",
      TransactionReference: "ORD-PASCAL",
      transactionReference: "ORD-CAMEL",
    });
    expect(norm.siteCode).toBe("pascal");
    expect(norm.transactionReference).toBe("ORD-PASCAL");
  });
});
