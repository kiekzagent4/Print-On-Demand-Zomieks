/* ------------------------------------------------------------------ *
 *  Seller Tools & Analytics                                           *
 *  Item 16: Print cost & profit calculator                             *
 *  Item 20: Automated email campaigns (frontend types + builder)      *
 *  Item 29: Seller analytics dashboard 2.0 (forecasting + funnels)    *
 *  Item 30: Automated order reports (PDF generation helper)           *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  ITEM 16: Profit Calculator                                          *
 * ================================================================== */

export interface ProfitBreakdown {
  sellingPrice: number;
  printCost: number;
  shippingCost: number;
  platformFee: number;
  platformFeePercent: number;
  vatAmount: number;
  netProfit: number;
  profitMargin: number; // as percentage
  markup: number; // as percentage over total cost
}

export interface ProfitCalculatorInput {
  sellingPrice: number;
  printCost: number;
  shippingCost?: number;
  platformFeePercent?: number;
  vatPercent?: number;
  includeVatInPrice?: boolean;
}

export function calculateProfit(input: ProfitCalculatorInput): ProfitBreakdown {
  const {
    sellingPrice,
    printCost,
    shippingCost = 0,
    platformFeePercent = 15,
    vatPercent = 15,
    includeVatInPrice = true,
  } = input;

  // Extract VAT if price-inclusive
  const vatAmount = includeVatInPrice
    ? (sellingPrice * vatPercent) / (100 + vatPercent)
    : (sellingPrice * vatPercent) / 100;

  const priceExVat = sellingPrice - (includeVatInPrice ? vatAmount : 0);
  const platformFee = (priceExVat * platformFeePercent) / 100;
  const totalCosts = printCost + shippingCost + platformFee + (includeVatInPrice ? vatAmount : 0);
  const netProfit = sellingPrice - totalCosts;
  const profitMargin = sellingPrice > 0 ? (netProfit / sellingPrice) * 100 : 0;
  const totalCost = printCost + shippingCost + platformFee;
  const markup = totalCost > 0 ? ((sellingPrice - totalCost) / totalCost) * 100 : 0;

  return {
    sellingPrice,
    printCost,
    shippingCost,
    platformFee,
    platformFeePercent,
    vatAmount,
    netProfit,
    profitMargin,
    markup,
  };
}

/** Find the selling price needed to hit a target profit. */
export function findPriceForTargetProfit(
  targetProfit: number,
  printCost: number,
  shippingCost: number = 0,
  platformFeePercent: number = 15,
  vatPercent: number = 15,
): number {
  // Solve: P - ((P/(1+vat)) * fee%) - vat - printCost - shipping = targetProfit
  // Simplified: P * (1 - (1/(1+vat/100)) * fee% - vat/(100+vat)) = targetProfit + printCost + shipping
  const vatFactor = vatPercent / (100 + vatPercent);
  const exVatFactor = 1 - vatFactor;
  const feeFactor = exVatFactor * (platformFeePercent / 100);
  const divisor = 1 - vatFactor - feeFactor;
  return (targetProfit + printCost + shippingCost) / divisor;
}

/** Suggest optimal pricing based on target margin. */
export function suggestPricing(
  printCost: number,
  targetMargin: number = 40,
  shippingCost: number = 0,
  platformFeePercent: number = 15,
  vatPercent: number = 15,
): { price: number; breakdown: ProfitBreakdown } {
  // Binary search for price that gives target margin
  let low = printCost;
  let high = printCost * 10;
  for (let i = 0; i < 30; i++) {
    const mid = (low + high) / 2;
    const breakdown = calculateProfit({
      sellingPrice: mid,
      printCost,
      shippingCost,
      platformFeePercent,
      vatPercent,
    });
    if (breakdown.profitMargin > targetMargin) high = mid;
    else low = mid;
  }
  const finalPrice = Math.ceil((low + high) / 2);
  return {
    price: finalPrice,
    breakdown: calculateProfit({
      sellingPrice: finalPrice,
      printCost,
      shippingCost,
      platformFeePercent,
      vatPercent,
    }),
  };
}

/* ================================================================== *
 *  ITEM 20: Automated Email Campaigns                                  *
 * ================================================================== */

export type EmailTrigger =
  | "on_signup"
  | "first_purchase"
  | "abandoned_cart"
  | "post_delivery"
  | "birthday"
  | "re_engagement" // 30+ days inactive
  | "custom_date";

export interface EmailSequenceStep {
  id: string;
  delayDays: number;
  subject: string;
  bodyHtml: string;
  bodyText: string;
}

export interface EmailSequence {
  id: string;
  name: string;
  trigger: EmailTrigger;
  enabled: boolean;
  steps: EmailSequenceStep[];
  createdBy: string; // sellerId
  createdAt: number;
}

/**
 * Merge personalization variables into email template.
 * Supports: {{name}}, {{productName}}, {{orderTotal}}, etc.
 */
export function renderEmailTemplate(
  template: string,
  vars: Record<string, string | number>,
): string {
  let result = template;
  for (const [key, value] of Object.entries(vars)) {
    result = result.replace(new RegExp(`{{\\s*${key}\\s*}}`, "g"), String(value));
  }
  return result;
}

/**
 * Pre-built email templates library.
 */
export const EMAIL_TEMPLATES: Record<string, { subject: string; bodyHtml: string; bodyText: string }> = {
  welcome: {
    subject: "Welcome to {{storeName}}! 🎉",
    bodyHtml: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:2rem">
      <h1 style="color:#7b2cbf">Hi {{firstName}}!</h1>
      <p>Welcome to our store. We're thrilled to have you.</p>
      <p>Explore our latest designs and use code <strong>WELCOME10</strong> for 10% off your first order.</p>
      <a href="{{storeUrl}}" style="display:inline-block;background:#7b2cbf;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none">Start Shopping</a>
    </div>`,
    bodyText: "Hi {{firstName}}!\n\nWelcome to {{storeName}}. Use code WELCOME10 for 10% off.\n\nStart shopping: {{storeUrl}}",
  },
  first_purchase_thankyou: {
    subject: "Thank you for your order, {{firstName}}!",
    bodyHtml: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:2rem">
      <h2>Thank you!</h2>
      <p>Your order {{orderNumber}} is being prepared. We'll email you when it ships.</p>
      <p>Order total: <strong>R{{orderTotal}}</strong></p>
    </div>`,
    bodyText: "Thank you for order {{orderNumber}}. Total: R{{orderTotal}}.",
  },
  re_engagement: {
    subject: "We miss you, {{firstName}}!",
    bodyHtml: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:2rem">
      <h2>Come back and save!</h2>
      <p>It's been a while. Here's 15% off to welcome you back.</p>
      <p>Code: <strong>COMEBACK15</strong></p>
      <a href="{{storeUrl}}">Shop now</a>
    </div>`,
    bodyText: "We miss you! Use COMEBACK15 for 15% off: {{storeUrl}}",
  },
};

/* ================================================================== *
 *  ITEM 29: Seller Analytics Dashboard 2.0                            *
 * ================================================================== */

export interface AnalyticsDataPoint {
  date: string; // YYYY-MM-DD
  revenue: number;
  orders: number;
  views: number;
  conversions: number;
}

export interface ForecastResult {
  nextWeek: number;
  nextMonth: number;
  confidence: "low" | "medium" | "high";
  trend: "up" | "down" | "flat";
}

/**
 * Simple linear regression forecast for revenue/orders.
 * @param history - Array of historical data points (sorted by date)
 */
export function forecastRevenue(history: AnalyticsDataPoint[]): ForecastResult {
  if (history.length < 7) {
    return { nextWeek: 0, nextMonth: 0, confidence: "low", trend: "flat" };
  }

  // Simple least-squares regression on revenue vs day index
  const n = history.length;
  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += history[i].revenue;
    sumXY += i * history[i].revenue;
    sumXX += i * i;
  }

  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;

  // Predict 7 days and 30 days ahead
  const nextWeek = Math.max(0, Array.from({ length: 7 }, (_, i) => intercept + slope * (n + i)).reduce((a, b) => a + b, 0));
  const nextMonth = Math.max(0, Array.from({ length: 30 }, (_, i) => intercept + slope * (n + i)).reduce((a, b) => a + b, 0));

  // Confidence based on data consistency (R²)
  const meanY = sumY / n;
  let ssTotal = 0, ssResid = 0;
  for (let i = 0; i < n; i++) {
    const predicted = intercept + slope * i;
    ssTotal += (history[i].revenue - meanY) ** 2;
    ssResid += (history[i].revenue - predicted) ** 2;
  }
  const r2 = ssTotal > 0 ? 1 - ssResid / ssTotal : 0;

  const confidence: "low" | "medium" | "high" = r2 > 0.7 ? "high" : r2 > 0.4 ? "medium" : "low";
  const trend: "up" | "down" | "flat" = slope > 0.1 ? "up" : slope < -0.1 ? "down" : "flat";

  return { nextWeek, nextMonth, confidence, trend };
}

/**
 * Calculate conversion funnel: views → carts → checkouts → paid.
 */
export interface FunnelData {
  views: number;
  addedToCart: number;
  startedCheckout: number;
  completedOrder: number;
  viewToCartRate: number;
  cartToCheckoutRate: number;
  checkoutToPaidRate: number;
  overallConversion: number;
}

export function computeFunnel(
  views: number,
  addedToCart: number,
  startedCheckout: number,
  completedOrder: number,
): FunnelData {
  return {
    views,
    addedToCart,
    startedCheckout,
    completedOrder,
    viewToCartRate: views > 0 ? (addedToCart / views) * 100 : 0,
    cartToCheckoutRate: addedToCart > 0 ? (startedCheckout / addedToCart) * 100 : 0,
    checkoutToPaidRate: startedCheckout > 0 ? (completedOrder / startedCheckout) * 100 : 0,
    overallConversion: views > 0 ? (completedOrder / views) * 100 : 0,
  };
}

/**
 * Find peak sales hours from order timestamps.
 */
export function findPeakHours(orderTimestamps: number[]): Record<number, number> {
  const hourCounts: Record<number, number> = {};
  for (let h = 0; h < 24; h++) hourCounts[h] = 0;
  for (const ts of orderTimestamps) {
    const hour = new Date(ts).getHours();
    hourCounts[hour]++;
  }
  return hourCounts;
}

/* ================================================================== *
 *  ITEM 30: PDF Report Generator (HTML-to-PDF via browser print)       *
 * ================================================================== */

export interface SellerReportData {
  period: "weekly" | "monthly";
  startDate: string;
  endDate: string;
  sellerName: string;
  totalRevenue: number;
  totalOrders: number;
  avgOrderValue: number;
  topProducts: Array<{ name: string; revenue: number; orders: number }>;
  refunds: number;
  payoutBalance: number;
}

/**
 * Generate printable HTML report that can be saved as PDF via browser.
 * Also usable with html2pdf.js for automated server-side generation.
 */
export function generateSellerReportHtml(data: SellerReportData): string {
  const formatCurrency = (n: number) => `R${n.toFixed(2)}`;
  const formatDate = (s: string) => new Date(s).toLocaleDateString("en-ZA");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>${data.period === "weekly" ? "Weekly" : "Monthly"} Report - ${data.sellerName}</title>
<style>
  body { font-family: -apple-system, "Segoe UI", Roboto, sans-serif; max-width: 800px; margin: 2rem auto; padding: 2rem; color: #1e293b; }
  h1 { color: #7b2cbf; margin-bottom: 0.5rem; }
  .subtitle { color: #64748b; margin-bottom: 2rem; }
  .metrics { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1rem; margin-bottom: 2rem; }
  .metric { background: #f8fafc; padding: 1rem; border-radius: 8px; }
  .metric-label { font-size: 0.8rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; }
  .metric-value { font-size: 1.5rem; font-weight: 700; margin-top: 0.25rem; }
  table { width: 100%; border-collapse: collapse; margin: 1rem 0; }
  th { background: #f8fafc; padding: 0.75rem; text-align: left; border-bottom: 2px solid #e5e7eb; }
  td { padding: 0.75rem; border-bottom: 1px solid #f3f4f6; }
  .footer { margin-top: 3rem; padding-top: 1rem; border-top: 1px solid #e5e7eb; color: #94a3b8; font-size: 0.8rem; }
</style>
</head>
<body>
  <h1>${data.period === "weekly" ? "Weekly" : "Monthly"} Sales Report</h1>
  <div class="subtitle">
    <strong>${data.sellerName}</strong><br>
    ${formatDate(data.startDate)} – ${formatDate(data.endDate)}
  </div>

  <div class="metrics">
    <div class="metric">
      <div class="metric-label">Total Revenue</div>
      <div class="metric-value">${formatCurrency(data.totalRevenue)}</div>
    </div>
    <div class="metric">
      <div class="metric-label">Total Orders</div>
      <div class="metric-value">${data.totalOrders}</div>
    </div>
    <div class="metric">
      <div class="metric-label">Average Order Value</div>
      <div class="metric-value">${formatCurrency(data.avgOrderValue)}</div>
    </div>
    <div class="metric">
      <div class="metric-label">Refunds Issued</div>
      <div class="metric-value">${formatCurrency(data.refunds)}</div>
    </div>
  </div>

  <h2>Top Selling Products</h2>
  <table>
    <thead>
      <tr><th>Product</th><th>Orders</th><th>Revenue</th></tr>
    </thead>
    <tbody>
      ${data.topProducts.map((p) => `
        <tr>
          <td>${escapeHtml(p.name)}</td>
          <td>${p.orders}</td>
          <td>${formatCurrency(p.revenue)}</td>
        </tr>
      `).join("")}
    </tbody>
  </table>

  <h2>Payout Balance</h2>
  <p style="font-size: 1.2rem">Current balance: <strong>${formatCurrency(data.payoutBalance)}</strong></p>

  <div class="footer">
    Generated by Zomieks POD on ${new Date().toLocaleString("en-ZA")}.<br>
    Report period: ${formatDate(data.startDate)} to ${formatDate(data.endDate)}.
  </div>

  <script>
    // Auto-print when opened in a new window (for PDF "save as")
    // window.print();
  </script>
</body>
</html>`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Download report as HTML file (user can print-to-PDF).
 */
export function downloadSellerReport(data: SellerReportData): void {
  const html = generateSellerReportHtml(data);
  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${data.sellerName}-${data.period}-report-${data.startDate}.html`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 100);
}
