/* ------------------------------------------------------------------ *
 *  Item 28: Fraud Detection for Orders                                 *
 *  Rule-based scoring system that flags suspicious orders for review.  *
 * ------------------------------------------------------------------ */

export interface FraudSignals {
  /** Order value in ZAR */
  orderValueZar: number;
  /** Age of buyer account in days (0 = just registered) */
  accountAgeDays: number;
  /** How many orders this buyer has placed before */
  previousOrderCount: number;
  /** IP address country code (e.g., "ZA", "US") */
  ipCountry?: string;
  /** Billing/shipping country */
  billingCountry?: string;
  /** Count of orders placed in the last hour from this account */
  ordersInLastHour: number;
  /** Count of distinct cards used in last 24h */
  uniqueCardsInLast24h: number;
  /** Does the shipping address match billing? */
  shippingMatchesBilling: boolean;
  /** Is the email domain from a disposable email provider? */
  disposableEmail: boolean;
  /** Has the buyer's previous orders triggered chargebacks? */
  hasChargebackHistory: boolean;
  /** Time of order (hour of day 0-23) */
  orderHour: number;
}

export interface FraudAssessment {
  /** 0-100, higher = more suspicious */
  riskScore: number;
  /** Severity level */
  level: "low" | "medium" | "high" | "critical";
  /** Human-readable flags */
  flags: string[];
  /** Recommended action */
  action: "auto_approve" | "review" | "manual_review" | "block";
}

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "tempmail.com", "10minutemail.com", "guerrillamail.com",
  "mailinator.com", "throwaway.email", "trashmail.com",
  "getnada.com", "maildrop.cc", "yopmail.com", "temp-mail.org",
]);

/**
 * Score an order for fraud risk.
 * Returns a risk assessment with flags and recommended action.
 */
export function assessFraudRisk(signals: FraudSignals): FraudAssessment {
  let score = 0;
  const flags: string[] = [];

  // High-value order from new account
  if (signals.accountAgeDays < 1 && signals.orderValueZar > 500) {
    score += 25;
    flags.push("New account (<24h) with high-value order");
  } else if (signals.accountAgeDays < 7 && signals.orderValueZar > 1000) {
    score += 15;
    flags.push("Recent account (<7 days) with high-value order");
  }

  // Rapid-fire orders (possible card testing)
  if (signals.ordersInLastHour >= 3) {
    score += 30;
    flags.push(`${signals.ordersInLastHour} orders placed in last hour (possible card testing)`);
  } else if (signals.ordersInLastHour >= 2) {
    score += 15;
    flags.push("Multiple orders in last hour");
  }

  // Multiple cards used (card testing pattern)
  if (signals.uniqueCardsInLast24h >= 3) {
    score += 35;
    flags.push(`${signals.uniqueCardsInLast24h} different cards used in 24h`);
  } else if (signals.uniqueCardsInLast24h >= 2) {
    score += 15;
    flags.push("Multiple cards attempted");
  }

  // IP country mismatch with billing
  if (signals.ipCountry && signals.billingCountry && signals.ipCountry !== signals.billingCountry) {
    score += 20;
    flags.push(`IP country (${signals.ipCountry}) doesn't match billing (${signals.billingCountry})`);
  }

  // Shipping doesn't match billing
  if (!signals.shippingMatchesBilling) {
    score += 10;
    flags.push("Shipping address differs from billing");
  }

  // Disposable email
  if (signals.disposableEmail) {
    score += 20;
    flags.push("Disposable email address");
  }

  // Chargeback history
  if (signals.hasChargebackHistory) {
    score += 30;
    flags.push("Previous chargeback on record");
  }

  // Very high order value (unusual)
  if (signals.orderValueZar > 5000) {
    score += 10;
    flags.push("Order value exceeds R5000");
  }

  // Suspicious hours (3am-5am local time)
  if (signals.orderHour >= 3 && signals.orderHour < 5) {
    score += 5;
    flags.push("Order placed during unusual hours (3-5am)");
  }

  // First-time buyer indicator
  if (signals.previousOrderCount === 0 && signals.orderValueZar > 2000) {
    score += 10;
    flags.push("First order with high value");
  }

  // Clamp score 0-100
  score = Math.min(100, score);

  // Determine level and action
  let level: FraudAssessment["level"];
  let action: FraudAssessment["action"];
  if (score >= 70) {
    level = "critical";
    action = "block";
  } else if (score >= 50) {
    level = "high";
    action = "manual_review";
  } else if (score >= 30) {
    level = "medium";
    action = "review";
  } else {
    level = "low";
    action = "auto_approve";
  }

  return { riskScore: score, level, flags, action };
}

/**
 * Check if an email domain is from a disposable provider.
 */
export function isDisposableEmail(email: string): boolean {
  const domain = email.toLowerCase().split("@")[1];
  if (!domain) return false;
  return DISPOSABLE_EMAIL_DOMAINS.has(domain);
}

/**
 * Simple IP-to-country lookup via Cloudflare's CF-IPCountry header.
 * Falls back to "ZZ" (unknown) if not available.
 */
export function getIpCountry(request: Request): string {
  return request.headers.get("cf-ipcountry") || "ZZ";
}
