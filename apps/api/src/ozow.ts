/**
 * Ozow payment integration utilities for Zomieks
 *
 * Handles:
 * - Payment hash generation (SHA512) for redirecting buyers to Ozow
 * - Webhook signature verification for incoming payment notifications
 * - Refund API: get auth token, submit refund, verify refund notifications
 *
 * All secrets (OZOW_SITE_CODE, OZOW_PRIVATE_KEY, OZOW_API_KEY) MUST be
 * stored as Cloudflare Worker secrets (wrangler secret put ...) — NEVER in
 * wrangler.toml [vars] or committed to source control.
 *
 * Ozow API reference: https://hub.ozow.com
 */

/* ------------------------------------------------------------------ */
/* Shared helpers                                                       */
/* ------------------------------------------------------------------ */

/** SHA-512 hash of a UTF-8 string — returns lowercase hex */
async function sha512hex(text: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-512", data);
  return [...new Uint8Array(hashBuffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Timing-safe string comparison (prevents timing oracle on hash checks) */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = 0;
  for (let i = 0; i < ea.length; i++) diff |= ea[i] ^ eb[i];
  return diff === 0;
}

/* ------------------------------------------------------------------ */
/* Payment initiation                                                   */
/* ------------------------------------------------------------------ */

export type OzowPaymentFields = {
  SiteCode: string;
  CountryCode: string;
  CurrencyCode: string;
  /** Amount as decimal string, e.g. "250.00" */
  Amount: string;
  TransactionReference: string;
  BankReference: string;
  Optional1?: string;
  Optional2?: string;
  Optional3?: string;
  Optional4?: string;
  Optional5?: string;
  Customer?: string;
  CancelUrl: string;
  ErrorUrl: string;
  SuccessUrl: string;
  NotifyUrl: string;
  /** "true" for test mode, "false" for live */
  IsTest: string;
};

/**
 * Generate the Ozow HashCheck for payment initiation.
 * Concatenation order matches the Ozow documentation field order.
 * Hash = SHA512(lowercase(all_values_concat + private_key))
 */
export async function generatePaymentHash(
  fields: OzowPaymentFields,
  privateKey: string,
): Promise<string> {
  const concat = [
    fields.SiteCode,
    fields.CountryCode,
    fields.CurrencyCode,
    fields.Amount,
    fields.TransactionReference,
    fields.BankReference,
    fields.Optional1 ?? "",
    fields.Optional2 ?? "",
    fields.Optional3 ?? "",
    fields.Optional4 ?? "",
    fields.Optional5 ?? "",
    fields.Customer ?? "",
    fields.CancelUrl,
    fields.ErrorUrl,
    fields.SuccessUrl,
    fields.NotifyUrl,
    fields.IsTest,
    privateKey,
  ]
    .join("")
    .toLowerCase();
  return sha512hex(concat);
}

/**
 * Build the complete Ozow payment POST fields (including HashCheck).
 * Returns an object suitable for form submission to https://pay.ozow.com/
 */
export async function buildOzowPaymentForm(
  fields: OzowPaymentFields,
  privateKey: string,
): Promise<Record<string, string>> {
  const hashCheck = await generatePaymentHash(fields, privateKey);
  return {
    SiteCode: fields.SiteCode,
    CountryCode: fields.CountryCode,
    CurrencyCode: fields.CurrencyCode,
    Amount: fields.Amount,
    TransactionReference: fields.TransactionReference,
    BankReference: fields.BankReference,
    Optional1: fields.Optional1 ?? "",
    Optional2: fields.Optional2 ?? "",
    Optional3: fields.Optional3 ?? "",
    Optional4: fields.Optional4 ?? "",
    Optional5: fields.Optional5 ?? "",
    Customer: fields.Customer ?? "",
    CancelUrl: fields.CancelUrl,
    ErrorUrl: fields.ErrorUrl,
    SuccessUrl: fields.SuccessUrl,
    NotifyUrl: fields.NotifyUrl,
    IsTest: fields.IsTest,
    HashCheck: hashCheck,
  };
}

/* ------------------------------------------------------------------ */
/* Payment initiation via REST API (PostPaymentRequest)                  */
/* ------------------------------------------------------------------ */

export type PostPaymentRequestResponse = {
  url: string;
  paymentRequestId: string;
} | {
  error: string;
};

/**
 * Create a payment URL via Ozow's PostPaymentRequest REST API.
 *
 * Unlike the form POST approach (buildOzowPaymentForm), this returns a
 * redirect URL that the merchant can send to the buyer or redirect to.
 *
 * Endpoint: POST https://api.ozow.com/PostPaymentRequest
 * Auth: ApiKey header
 *
 * Supports optional `bankId` for bank pullout buttons (Capitec Pay, ABSA Pay).
 * When bankId is provided, the buyer is routed directly to that bank's flow.
 */
export async function postPaymentRequest(
  fields: OzowPaymentFields,
  apiKey: string,
  privateKey: string,
  bankId?: string,
): Promise<PostPaymentRequestResponse> {
  try {
    const hashCheck = await generatePaymentHash(fields, privateKey);
    const body: Record<string, unknown> = {
      siteCode: fields.SiteCode,
      countryCode: fields.CountryCode,
      currencyCode: fields.CurrencyCode,
      amount: parseFloat(fields.Amount),
      transactionReference: fields.TransactionReference,
      bankReference: fields.BankReference,
      optional1: fields.Optional1 ?? "",
      optional2: fields.Optional2 ?? "",
      optional3: fields.Optional3 ?? "",
      optional4: fields.Optional4 ?? "",
      optional5: fields.Optional5 ?? "",
      customer: fields.Customer ?? "",
      cancelUrl: fields.CancelUrl,
      errorUrl: fields.ErrorUrl,
      successUrl: fields.SuccessUrl,
      notifyUrl: fields.NotifyUrl,
      isTest: fields.IsTest === "true",
      hashCheck,
    };

    // Bank pullout: if a specific bank is requested, include bankId
    // so Ozow routes the buyer directly to that bank's payment flow.
    if (bankId) {
      body.bankId = bankId;
    }

    const apiBase = getOzowApiBase(fields.IsTest === "true");
    const res = await fetch(`${apiBase}/PostPaymentRequest`, {
      method: "POST",
      headers: {
        ApiKey: apiKey,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error("[Ozow] PostPaymentRequest failed:", res.status, text);
      return { error: `Ozow API error ${res.status}: ${text}` };
    }

    const data = await res.json() as {
      url?: string;
      Url?: string;
      paymentRequestId?: string;
      PaymentRequestId?: string;
      errorMessage?: string | null;
      ErrorMessage?: string | null;
    };

    const errorMessage = data.errorMessage ?? data.ErrorMessage;
    if (errorMessage) {
      return { error: errorMessage };
    }

    const url = data.url ?? data.Url;
    const paymentRequestId = data.paymentRequestId ?? data.PaymentRequestId;
    if (!url) {
      return { error: "Ozow did not return a payment URL" };
    }

    return { url, paymentRequestId: paymentRequestId ?? "" };
  } catch (err) {
    console.error("[Ozow] PostPaymentRequest error:", err);
    return { error: String(err) };
  }
}

/* ------------------------------------------------------------------ */
/* Payment webhook verification                                         */
/* ------------------------------------------------------------------ */

export type OzowWebhookPayload = {
  SiteCode?: string;
  TransactionId?: string;
  TransactionReference?: string;
  Amount?: string;
  Optional1?: string;
  Optional2?: string;
  Optional3?: string;
  Optional4?: string;
  Optional5?: string;
  CurrencyCode?: string;
  IsTest?: string;
  Status?: string;
  StatusMessage?: string;
  Hash?: string;
  // Ozow may also POST as camelCase, so include both
  siteCode?: string;
  transactionId?: string;
  transactionReference?: string;
  amount?: string;
  currencyCode?: string;
  isTest?: string;
  status?: string;
  statusMessage?: string;
  hash?: string;
};

/** Normalise webhook payload — Ozow sends both PascalCase and camelCase */
export function normaliseWebhookPayload(raw: OzowWebhookPayload): {
  siteCode: string;
  transactionId: string;
  transactionReference: string;
  amount: string;
  optional1: string;
  optional2: string;
  optional3: string;
  optional4: string;
  optional5: string;
  currencyCode: string;
  isTest: string;
  status: string;
  statusMessage: string;
  hash: string;
} {
  return {
    siteCode: raw.SiteCode ?? raw.siteCode ?? "",
    transactionId: raw.TransactionId ?? raw.transactionId ?? "",
    transactionReference: raw.TransactionReference ?? raw.transactionReference ?? "",
    amount: raw.Amount ?? raw.amount ?? "",
    optional1: raw.Optional1 ?? "",
    optional2: raw.Optional2 ?? "",
    optional3: raw.Optional3 ?? "",
    optional4: raw.Optional4 ?? "",
    optional5: raw.Optional5 ?? "",
    currencyCode: raw.CurrencyCode ?? raw.currencyCode ?? "",
    isTest: raw.IsTest ?? raw.isTest ?? "",
    status: raw.Status ?? raw.status ?? "",
    statusMessage: raw.StatusMessage ?? raw.statusMessage ?? "",
    hash: raw.Hash ?? raw.hash ?? "",
  };
}

/**
 * Verify the Ozow payment webhook hash.
 * Hash = SHA512(lowercase(SiteCode + TransactionId + TransactionReference +
 *   Amount + Optional1-5 + CurrencyCode + IsTest + Status + private_key))
 */
export async function verifyPaymentWebhookHash(
  payload: OzowWebhookPayload,
  privateKey: string,
): Promise<boolean> {
  const p = normaliseWebhookPayload(payload);
  const concat = [
    p.siteCode,
    p.transactionId,
    p.transactionReference,
    p.amount,
    p.optional1,
    p.optional2,
    p.optional3,
    p.optional4,
    p.optional5,
    p.currencyCode,
    p.isTest,
    p.status,
    privateKey,
  ]
    .join("")
    .toLowerCase();
  const expected = await sha512hex(concat);
  return timingSafeEqual(expected, p.hash.toLowerCase());
}

/* ------------------------------------------------------------------ */
/* Refund API                                                           */
/* ------------------------------------------------------------------ */

const OZOW_API_BASE_LIVE = "https://api.ozow.com";
const OZOW_API_BASE_TEST = "https://stagingapi.ozow.com";

function getOzowApiBase(isTest: boolean): string {
  return isTest ? OZOW_API_BASE_TEST : OZOW_API_BASE_LIVE;
}

/**
 * Get a short-lived Ozow API bearer token.
 * The token is used for all subsequent API calls until it expires.
 */
export async function getOzowAuthToken(apiKey: string): Promise<string | null> {
  try {
    const res = await fetch(`${OZOW_API_BASE_LIVE}/GetToken`, {
      method: "POST",
      headers: { ApiKey: apiKey, Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error("[Ozow] GetToken failed:", res.status, await res.text().catch(() => ""));
      return null;
    }
    const data = await res.json() as { token?: string; Token?: string };
    return data.token ?? data.Token ?? null;
  } catch (err) {
    console.error("[Ozow] GetToken error:", err);
    return null;
  }
}

export type OzowRefundRequest = {
  /** Your internal refund identifier */
  Id: string;
  /** Ozow's original TransactionId for the payment being refunded */
  TransactionId: string;
  /** Amount to refund in rands (e.g. 250.00) */
  Amount: string;
  /** URL that Ozow will POST refund status updates to */
  NotifyUrl: string;
  /** Reason for the refund */
  RefundReason: string;
};

export type OzowRefundResponse = {
  refundId: string | null;
  isSuccessful: boolean;
  errors: string[];
};

/**
 * Generate the HashCheck for a refund request.
 * Hash = SHA512(lowercase(Id + TransactionId + Amount + NotifyUrl + RefundReason + private_key))
 */
async function generateRefundHash(
  req: OzowRefundRequest,
  privateKey: string,
): Promise<string> {
  const concat = [
    req.Id,
    req.TransactionId,
    req.Amount,
    req.NotifyUrl,
    req.RefundReason,
    privateKey,
  ]
    .join("")
    .toLowerCase();
  return sha512hex(concat);
}

/**
 * Submit a refund request to Ozow.
 * Requires a valid bearer token from getOzowAuthToken().
 */
export async function submitOzowRefund(
  token: string,
  req: OzowRefundRequest,
  privateKey: string,
): Promise<OzowRefundResponse> {
  try {
    const hashCheck = await generateRefundHash(req, privateKey);
    const body = new URLSearchParams({
      Id: req.Id,
      TransactionId: req.TransactionId,
      Amount: req.Amount,
      NotifyUrl: req.NotifyUrl,
      RefundReason: req.RefundReason,
      HashCheck: hashCheck,
    });

    const res = await fetch(`${OZOW_API_BASE_LIVE}/Merchant/RequestRefund`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: body.toString(),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error("[Ozow] RequestRefund failed:", res.status, text);
      return { refundId: null, isSuccessful: false, errors: [`HTTP ${res.status}: ${text}`] };
    }

    const data = await res.json() as {
      RefundId?: string;
      refundId?: string;
      IsSuccessful?: boolean;
      isSuccessful?: boolean;
      Errors?: string[];
      errors?: string[];
    };

    return {
      refundId: data.RefundId ?? data.refundId ?? null,
      isSuccessful: data.IsSuccessful ?? data.isSuccessful ?? false,
      errors: data.Errors ?? data.errors ?? [],
    };
  } catch (err) {
    console.error("[Ozow] RequestRefund error:", err);
    return { refundId: null, isSuccessful: false, errors: [String(err)] };
  }
}

/* ------------------------------------------------------------------ */
/* Refund webhook verification                                          */
/* ------------------------------------------------------------------ */

export type OzowRefundWebhookPayload = {
  AccountNumber?: string;
  accountNumber?: string;
  Status?: string;
  status?: string;
  StatusDescription?: string;
  statusDescription?: string;
  StatusMessage?: string;
  statusMessage?: string;
  Hash?: string;
  hash?: string;
};

/**
 * Verify the Ozow refund notification hash.
 * Hash = SHA512(lowercase(AccountNumber + Status + StatusDescription + StatusMessage + private_key))
 */
export async function verifyRefundWebhookHash(
  payload: OzowRefundWebhookPayload,
  privateKey: string,
): Promise<boolean> {
  const accountNumber = payload.AccountNumber ?? payload.accountNumber ?? "";
  const status = payload.Status ?? payload.status ?? "";
  const statusDescription = payload.StatusDescription ?? payload.statusDescription ?? "";
  const statusMessage = payload.StatusMessage ?? payload.statusMessage ?? "";
  const hash = payload.Hash ?? payload.hash ?? "";

  const concat = [accountNumber, status, statusDescription, statusMessage, privateKey]
    .join("")
    .toLowerCase();
  const expected = await sha512hex(concat);
  return timingSafeEqual(expected, hash.toLowerCase());
}

/* ------------------------------------------------------------------ */
/* Transaction query (for refund lookup)                               */
/* ------------------------------------------------------------------ */

/**
 * Query a transaction by Ozow's own TransactionId.
 * Used to verify the transaction exists and get the amount before refunding.
 */
export async function getOzowTransaction(
  apiKey: string,
  siteCode: string,
  transactionId: string,
): Promise<Record<string, unknown> | null> {
  try {
    const url = `${OZOW_API_BASE_LIVE}/GetTransaction?siteCode=${encodeURIComponent(siteCode)}&transactionId=${encodeURIComponent(transactionId)}`;
    const res = await fetch(url, {
      headers: { ApiKey: apiKey, Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    return await res.json() as Record<string, unknown>;
  } catch {
    return null;
  }
}
