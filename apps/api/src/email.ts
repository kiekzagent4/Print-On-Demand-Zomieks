/**
 * Email service for Zomieks platform.
 * Uses Resend API for transactional email delivery.
 * Falls back to logging when RESEND_API_KEY is not configured.
 */

const RESEND_API_URL = "https://api.resend.com/emails";
const DEFAULT_FROM_EMAIL = "Zomieks <info@zomieks.com>";

interface EmailPayload {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail(
  payload: EmailPayload,
  resendApiKey?: string,
  fromEmail?: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!resendApiKey) {
    console.log(`[EMAIL] (no API key) Would send to ${payload.to}: ${payload.subject}`);
    return { ok: true };
  }

  // Strip control characters from subject to prevent header injection
  const safeSubject = payload.subject.replace(/[\r\n\0]/g, " ").slice(0, 200);

  // Hard timeout so a hung Resend endpoint can't burn the Worker's 30s CPU budget.
  const doFetch = () =>
    fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: fromEmail || DEFAULT_FROM_EMAIL,
        to: payload.to,
        subject: safeSubject,
        html: payload.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });

  try {
    let res = await doFetch();

    // Retry once on 5xx errors
    if (!res.ok && res.status >= 500) {
      console.error("[email] retry after transient failure...");
      await new Promise((r) => setTimeout(r, 500));
      res = await doFetch();
    }

    if (!res.ok) {
      const err = await res.text();
      console.error("[EMAIL] Resend error:", err);
      return { ok: false, error: err };
    }
    return { ok: true };
  } catch (err) {
    // Retry once on network errors
    console.error("[email] retry after transient failure...");
    try {
      await new Promise((r) => setTimeout(r, 500));
      const res = await doFetch();
      if (!res.ok) {
        const errText = await res.text();
        console.error("[EMAIL] Resend error:", errText);
        return { ok: false, error: errText };
      }
      return { ok: true };
    } catch (retryErr) {
      console.error("[EMAIL] Send failed after retry:", retryErr);
      return { ok: false, error: String(retryErr) };
    }
  }
}

/* ---- Template Helpers ---- */

const LOGO_SVG = `<table cellpadding="0" cellspacing="0" style="margin:0 auto 16px;">
  <tr>
    <td style="background:white;border-radius:14px;width:56px;height:56px;text-align:center;vertical-align:middle;box-shadow:0 4px 16px rgba(0,0,0,0.18);">
      <span style="font-size:28px;font-weight:900;color:#7b2cbf;font-family:'Inter',system-ui,sans-serif;line-height:56px;display:block;">Z</span>
    </td>
  </tr>
</table>`;

function brandedLogoSvg(letter: string, accentColor: string): string {
  return `<table cellpadding="0" cellspacing="0" style="margin:0 auto 16px;">
  <tr>
    <td style="background:white;border-radius:14px;width:56px;height:56px;text-align:center;vertical-align:middle;box-shadow:0 4px 16px rgba(0,0,0,0.18);">
      <span style="font-size:28px;font-weight:900;color:${accentColor};font-family:'Inter',system-ui,sans-serif;line-height:56px;display:block;">${letter}</span>
    </td>
  </tr>
</table>`;
}

interface BrandingOptions {
  headerAccent?: string;
  storeName?: string;
  subtitle?: string;
  logoLetter?: string;
  logoAccentColor?: string;
}

function baseTemplate(content: string, headerAccentOrOptions?: string | BrandingOptions): string {
  let headerBg = "linear-gradient(135deg, #7b2cbf 0%, #6366f1 100%)";
  let headerTitle = "Zomieks";
  let headerSubtitle = "South Africa's Print-on-Demand Platform";
  let logoHtml = LOGO_SVG;

  if (typeof headerAccentOrOptions === "string") {
    headerBg = headerAccentOrOptions;
  } else if (headerAccentOrOptions) {
    if (headerAccentOrOptions.headerAccent) headerBg = headerAccentOrOptions.headerAccent;
    if (headerAccentOrOptions.storeName) headerTitle = headerAccentOrOptions.storeName;
    if (headerAccentOrOptions.subtitle) headerSubtitle = headerAccentOrOptions.subtitle;
    if (headerAccentOrOptions.logoLetter && headerAccentOrOptions.logoAccentColor) {
      logoHtml = brandedLogoSvg(headerAccentOrOptions.logoLetter, headerAccentOrOptions.logoAccentColor);
    }
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <title>${escHtml(headerTitle)}</title>
</head>
<body style="margin:0;padding:0;font-family:'Inter',system-ui,-apple-system,BlinkMacSystemFont,sans-serif;background:#f0f2f5;-webkit-font-smoothing:antialiased;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f0f2f5;">
    <tr>
      <td align="center" style="padding:40px 16px 48px;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">

          <!-- ===== HEADER ===== -->
          <tr>
            <td>
              <div style="background:${headerBg};border-radius:20px 20px 0 0;padding:36px 40px 32px;text-align:center;">
                ${logoHtml}
                <div style="color:white;font-size:24px;font-weight:800;letter-spacing:-0.5px;line-height:1;">${escHtml(headerTitle)}</div>
                <div style="color:rgba(255,255,255,0.72);font-size:12px;font-weight:500;margin-top:6px;letter-spacing:0.5px;text-transform:uppercase;">${escHtml(headerSubtitle)}</div>
              </div>
            </td>
          </tr>

          <!-- ===== BODY ===== -->
          <tr>
            <td>
              <div style="background:#ffffff;padding:40px;border-radius:0 0 20px 20px;box-shadow:0 8px 32px rgba(123,44,191,0.10);">
                ${content}
              </div>
            </td>
          </tr>

          <!-- ===== FOOTER ===== -->
          <tr>
            <td style="padding:28px 0 0;text-align:center;">
              <p style="margin:0 0 6px;font-size:13px;color:#9ca3af;">
                <a href="https://www.zomieks.com" style="color:#7b2cbf;text-decoration:none;font-weight:600;">zomieks.com</a>
                &nbsp;·&nbsp;
                <a href="https://www.zomieks.com/support" style="color:#6b7280;text-decoration:none;">Support</a>
                &nbsp;·&nbsp;
                <a href="https://www.zomieks.com/privacy" style="color:#6b7280;text-decoration:none;">Privacy</a>
              </p>
              <p style="margin:0;font-size:12px;color:#d1d5db;">© 2025 Zomieks · Made with ♥ in South Africa</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** Escape HTML entities to prevent injection in email templates */
function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Reusable styled CTA button */
function ctaButton(label: string, url: string, gradient?: string): string {
  const bg = gradient || "linear-gradient(135deg, #7b2cbf 0%, #6366f1 100%)";
  return `<table cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 4px;">
  <tr>
    <td style="border-radius:10px;background:${bg};">
      <a href="${escHtml(url)}" style="display:inline-block;padding:14px 32px;color:white;text-decoration:none;font-size:15px;font-weight:700;letter-spacing:0.2px;border-radius:10px;">${escHtml(label)}</a>
    </td>
  </tr>
</table>`;
}

/** Reusable info card */
function infoCard(content: string, bg: string, border: string): string {
  return `<div style="background:${bg};border-left:4px solid ${border};border-radius:10px;padding:18px 20px;margin:24px 0;">${content}</div>`;
}

/** Section divider */
const divider = `<div style="height:1px;background:linear-gradient(90deg,transparent,#e9d5ff,transparent);margin:28px 0;"></div>`;

/* ================================================================
   EMAIL TEMPLATES
   ================================================================ */

export function emailVerificationEmail(name: string, verifyUrl: string): EmailPayload {
  return {
    to: "",
    subject: "Verify Your Email — Zomieks",
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">✉️</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">Verify Your Email</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">One quick step to unlock all features.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 24px;">Hi <strong style="color:#0e1318;">${escHtml(name)}</strong>, please click the button below to verify your email address. This link is valid for <strong>24 hours</strong>.</p>

      ${ctaButton("Verify My Email", verifyUrl)}

      ${divider}
      <p style="color:#9ca3af;font-size:13px;text-align:center;margin:0;">If the button doesn't work, copy this link into your browser:<br><span style="color:#7b2cbf;font-size:12px;word-break:break-all;">${escHtml(verifyUrl)}</span></p>
    `),
  };
}

/**
 * Lightweight verification code email — minimal HTML for fastest possible delivery.
 * Uses a simple inline layout instead of the full branded template to reduce
 * payload size and Resend processing time.
 */
export function emailVerificationCodeEmail(name: string, code: string): EmailPayload {
  return {
    to: "",
    subject: `${code} is your Zomieks verification code`,
    html: `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:40px 20px;font-family:system-ui,sans-serif;background:#f5f5f5;">
<div style="max-width:400px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;text-align:center;">
<div style="font-size:32px;font-weight:900;color:#7b2cbf;margin-bottom:8px;">Zomieks</div>
<p style="color:#374151;font-size:15px;margin:0 0 24px;">Hi ${escHtml(name)}, here's your verification code:</p>
<div style="background:#f3f0ff;border:2px solid #ddd6fe;border-radius:12px;padding:16px 24px;margin:0 auto 24px;display:inline-block;">
<span style="font-size:32px;font-weight:900;letter-spacing:8px;color:#7b2cbf;font-family:monospace;">${code}</span>
</div>
<p style="color:#9ca3af;font-size:12px;margin:0;">Expires in 24 hours. Didn't sign up? Ignore this.</p>
</div></body></html>`,
  };
}

export function welcomeEmail(name: string): EmailPayload {
  return {
    to: "",
    subject: "Welcome to Zomieks — Let's Build Your Brand! 🎨",
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">🎨</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">Welcome to Zomieks!</h1>
        <p style="margin:0;font-size:16px;color:#6b7581;font-weight:500;">Your creative journey starts here.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">Hey <strong style="color:#0e1318;">${name}</strong>! We're thrilled to have you on board. Your seller account is live and ready — now it's time to turn your creativity into cash. 💜</p>

      ${infoCard(`
        <p style="margin:0 0 12px;font-size:14px;font-weight:700;color:#5a189a;text-transform:uppercase;letter-spacing:0.5px;">Your Next Steps</p>
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="padding:8px 0;vertical-align:top;">
              <span style="display:inline-block;background:#7b2cbf;color:white;font-weight:700;font-size:12px;border-radius:50%;width:22px;height:22px;text-align:center;line-height:22px;margin-right:12px;">1</span>
              <span style="color:#3b434c;font-size:14px;font-weight:500;">Design your first product in the studio</span>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 0;vertical-align:top;">
              <span style="display:inline-block;background:#6366f1;color:white;font-weight:700;font-size:12px;border-radius:50%;width:22px;height:22px;text-align:center;line-height:22px;margin-right:12px;">2</span>
              <span style="color:#3b434c;font-size:14px;font-weight:500;">Set your markup price &amp; publish</span>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 0;vertical-align:top;">
              <span style="display:inline-block;background:#8131d2;color:white;font-weight:700;font-size:12px;border-radius:50%;width:22px;height:22px;text-align:center;line-height:22px;margin-right:12px;">3</span>
              <span style="color:#3b434c;font-size:14px;font-weight:500;">Share your store link &amp; start earning</span>
            </td>
          </tr>
        </table>
      `, "rgba(123,44,191,0.06)", "#7b2cbf")}

      ${ctaButton("Open My Dashboard →", "https://www.zomieks.com/dashboard")}

      ${divider}
      <p style="color:#9ca3af;font-size:13px;text-align:center;margin:0;">Got questions? Reply to this email or visit our <a href="https://www.zomieks.com/support" style="color:#7b2cbf;text-decoration:none;font-weight:600;">support centre</a>.</p>
    `),
  };
}

export function passwordResetEmail(name: string, resetUrl: string): EmailPayload {
  return {
    to: "",
    subject: "Reset Your Password — Zomieks",
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">🔐</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">Password Reset</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">We received a reset request for your account.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 8px;">Hi <strong style="color:#0e1318;">${name}</strong>,</p>
      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 24px;">No worries — it happens to the best of us. Click the button below to set a new password. This link is valid for <strong>1 hour</strong>.</p>

      ${ctaButton("Reset My Password", resetUrl)}

      ${infoCard(`
        <p style="margin:0;font-size:13px;color:#92400e;font-weight:600;">⚠️ Didn't request this?</p>
        <p style="margin:6px 0 0;font-size:13px;color:#78350f;line-height:1.6;">If you didn't request a password reset, your account is safe — simply ignore this email. No changes have been made.</p>
      `, "#fefce8", "#f59e0b")}

      ${divider}
      <p style="color:#9ca3af;font-size:13px;text-align:center;margin:0;">If the button doesn't work, copy this link into your browser:<br><span style="color:#7b2cbf;font-size:12px;word-break:break-all;">${resetUrl}</span></p>
    `),
  };
}

export function orderConfirmationEmail(
  orderRef: string,
  productName: string,
  total: number,
  buyerName: string,
  storeName?: string,
  siteBaseUrl?: string,
  storePrimaryColor?: string,
  storeSecondaryColor?: string,
): EmailPayload {
  const displayStore = storeName || "Zomieks";
  const baseUrl = siteBaseUrl || "https://www.zomieks.com";
  const primary = storePrimaryColor || "#7b2cbf";
  const secondary = storeSecondaryColor || "#6366f1";
  const gradient = `linear-gradient(135deg, ${primary} 0%, ${secondary} 100%)`;
  const storeInitial = displayStore.charAt(0).toUpperCase();

  return {
    to: "",
    subject: `Order Confirmed — ${orderRef} from ${displayStore} ✅`,
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="display:inline-block;background:linear-gradient(135deg,#10b981,#059669);border-radius:50%;width:64px;height:64px;line-height:64px;text-align:center;margin-bottom:16px;font-size:32px;">✓</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">Order Confirmed!</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">Your order from <strong>${escHtml(displayStore)}</strong> is on its way.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">Hey <strong style="color:#0e1318;">${escHtml(buyerName || "there")}</strong>, thank you for your purchase from <strong>${escHtml(displayStore)}</strong>! Here's a summary of your order:</p>

      <div style="background:linear-gradient(135deg,${primary}0F,${secondary}0F);border:1px solid ${primary}26;border-radius:12px;padding:20px 24px;margin:0 0 24px;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="padding:6px 0;font-size:13px;color:#6b7581;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Order Reference</td>
            <td style="padding:6px 0;font-size:14px;color:#0e1318;font-weight:700;text-align:right;font-family:monospace;">${escHtml(orderRef)}</td>
          </tr>
          <tr>
            <td colspan="2" style="padding:2px 0;"><div style="height:1px;background:${primary}1A;"></div></td>
          </tr>
          <tr>
            <td style="padding:6px 0;font-size:13px;color:#6b7581;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Product</td>
            <td style="padding:6px 0;font-size:14px;color:#0e1318;font-weight:600;text-align:right;">${escHtml(productName)}</td>
          </tr>
          <tr>
            <td colspan="2" style="padding:2px 0;"><div style="height:1px;background:${primary}1A;"></div></td>
          </tr>
          <tr>
            <td style="padding:10px 0 6px;font-size:14px;color:#0e1318;font-weight:700;">Total Paid</td>
            <td style="padding:10px 0 6px;font-size:22px;font-weight:900;color:${primary};text-align:right;letter-spacing:-0.5px;">R${total.toFixed(2)}</td>
          </tr>
        </table>
      </div>

      <p style="color:#3b434c;font-size:14px;line-height:1.7;margin:0 0 4px;">We'll send you updates as your order moves through printing and shipping. Keep an eye on your inbox!</p>

      ${ctaButton("Track My Order", `${baseUrl}/track-order?ref=${orderRef}`, gradient)}
    `, {
      headerAccent: gradient,
      storeName: displayStore,
      subtitle: "Your order is on its way!",
      logoLetter: storeInitial,
      logoAccentColor: primary,
    }),
  };
}

export function orderPrintingEmail(orderRef: string, productName: string, buyerName: string): EmailPayload {
  return {
    to: "",
    subject: `Your Order is Being Printed — ${orderRef} 🖨️`,
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">🖨️</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">It's Being Printed!</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">Your custom order is on the press right now.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">Great news, <strong style="color:#0e1318;">${buyerName || "there"}</strong>! Your order <strong style="color:#7b2cbf;">${orderRef}</strong> for <strong>${productName}</strong> is currently being printed.</p>

      <!-- Progress bar -->
      <div style="margin:24px 0;">
        <p style="margin:0 0 10px;font-size:12px;font-weight:700;color:#6b7581;text-transform:uppercase;letter-spacing:0.5px;">Order Progress</p>
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td width="25%" style="text-align:center;padding:0 4px;">
              <div style="background:#10b981;border-radius:100px;height:6px;margin-bottom:8px;"></div>
              <div style="font-size:11px;color:#10b981;font-weight:700;">Confirmed</div>
            </td>
            <td width="25%" style="text-align:center;padding:0 4px;">
              <div style="background:#7b2cbf;border-radius:100px;height:6px;margin-bottom:8px;"></div>
              <div style="font-size:11px;color:#7b2cbf;font-weight:700;">Printing</div>
            </td>
            <td width="25%" style="text-align:center;padding:0 4px;">
              <div style="background:#e2e5ea;border-radius:100px;height:6px;margin-bottom:8px;"></div>
              <div style="font-size:11px;color:#9ca3af;">Shipped</div>
            </td>
            <td width="25%" style="text-align:center;padding:0 4px;">
              <div style="background:#e2e5ea;border-radius:100px;height:6px;margin-bottom:8px;"></div>
              <div style="font-size:11px;color:#9ca3af;">Delivered</div>
            </td>
          </tr>
        </table>
      </div>

      <p style="color:#3b434c;font-size:14px;line-height:1.7;margin:20px 0 4px;">We'll notify you the moment your order is on its way to you. 🚚</p>

      ${ctaButton("Track My Order", `https://www.zomieks.com/track-order?ref=${orderRef}`)}
    `),
  };
}

export function orderShippedEmail(orderRef: string, productName: string, buyerName: string, trackingNumber?: string, courier?: string): EmailPayload {
  const trackingBlock = trackingNumber
    ? infoCard(`
        <p style="margin:0 0 12px;font-size:14px;font-weight:700;color:#5a189a;text-transform:uppercase;letter-spacing:0.5px;">📦 Tracking Details</p>
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          ${courier ? `<tr><td style="padding:4px 0;font-size:13px;color:#6b7581;width:40%;">Courier</td><td style="font-size:14px;color:#0e1318;font-weight:700;">${escHtml(courier)}</td></tr>` : ""}
          <tr><td style="padding:4px 0;font-size:13px;color:#6b7581;width:40%;">Tracking No.</td><td style="font-size:14px;color:#7b2cbf;font-weight:800;font-family:monospace;">${escHtml(trackingNumber)}</td></tr>
        </table>
      `, "rgba(123,44,191,0.06)", "#7b2cbf")
    : "";

  return {
    to: "",
    subject: `Your Order Has Shipped — ${orderRef} 🚚`,
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">🚚</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">It's On Its Way!</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">Your order has left the building.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 8px;">Hey <strong style="color:#0e1318;">${buyerName || "there"}</strong>! 🎉</p>
      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">Your order <strong style="color:#7b2cbf;">${orderRef}</strong> for <strong>${productName}</strong> has been dispatched and is on its way to you.</p>

      <!-- Progress bar -->
      <div style="margin:24px 0;">
        <p style="margin:0 0 10px;font-size:12px;font-weight:700;color:#6b7581;text-transform:uppercase;letter-spacing:0.5px;">Order Progress</p>
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td width="25%" style="text-align:center;padding:0 4px;">
              <div style="background:#10b981;border-radius:100px;height:6px;margin-bottom:8px;"></div>
              <div style="font-size:11px;color:#10b981;font-weight:700;">Confirmed</div>
            </td>
            <td width="25%" style="text-align:center;padding:0 4px;">
              <div style="background:#10b981;border-radius:100px;height:6px;margin-bottom:8px;"></div>
              <div style="font-size:11px;color:#10b981;font-weight:700;">Printed</div>
            </td>
            <td width="25%" style="text-align:center;padding:0 4px;">
              <div style="background:#7b2cbf;border-radius:100px;height:6px;margin-bottom:8px;"></div>
              <div style="font-size:11px;color:#7b2cbf;font-weight:700;">Shipped</div>
            </td>
            <td width="25%" style="text-align:center;padding:0 4px;">
              <div style="background:#e2e5ea;border-radius:100px;height:6px;margin-bottom:8px;"></div>
              <div style="font-size:11px;color:#9ca3af;">Delivered</div>
            </td>
          </tr>
        </table>
      </div>

      ${trackingBlock}

      <p style="color:#3b434c;font-size:14px;line-height:1.7;margin:0 0 4px;">Estimated delivery: <strong>3–5 business days</strong>. Hang tight — it's almost there! ⏳</p>

      ${ctaButton("Track My Order", `https://www.zomieks.com/track-order?ref=${orderRef}`)}
    `),
  };
}

export function orderDeliveredEmail(orderRef: string, productName: string, buyerName: string): EmailPayload {
  return {
    to: "",
    subject: `Your Order Has Been Delivered — ${orderRef} 🎉`,
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">🎉</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">Delivered!</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">Your custom gear has arrived.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">Hey <strong style="color:#0e1318;">${buyerName || "there"}</strong>! Your order <strong style="color:#7b2cbf;">${orderRef}</strong> for <strong>${productName}</strong> has been delivered. We hope you absolutely love it! 💜</p>

      <!-- Full progress bar -->
      <div style="margin:24px 0;">
        <p style="margin:0 0 10px;font-size:12px;font-weight:700;color:#6b7581;text-transform:uppercase;letter-spacing:0.5px;">Order Complete</p>
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td width="25%" style="text-align:center;padding:0 4px;">
              <div style="background:#10b981;border-radius:100px;height:6px;margin-bottom:8px;"></div>
              <div style="font-size:11px;color:#10b981;font-weight:700;">Confirmed</div>
            </td>
            <td width="25%" style="text-align:center;padding:0 4px;">
              <div style="background:#10b981;border-radius:100px;height:6px;margin-bottom:8px;"></div>
              <div style="font-size:11px;color:#10b981;font-weight:700;">Printed</div>
            </td>
            <td width="25%" style="text-align:center;padding:0 4px;">
              <div style="background:#10b981;border-radius:100px;height:6px;margin-bottom:8px;"></div>
              <div style="font-size:11px;color:#10b981;font-weight:700;">Shipped</div>
            </td>
            <td width="25%" style="text-align:center;padding:0 4px;">
              <div style="background:#10b981;border-radius:100px;height:6px;margin-bottom:8px;"></div>
              <div style="font-size:11px;color:#10b981;font-weight:700;">Delivered</div>
            </td>
          </tr>
        </table>
      </div>

      ${infoCard(`
        <p style="margin:0;font-size:14px;font-weight:700;color:#065f46;">Enjoying your new gear?</p>
        <p style="margin:6px 0 0;font-size:13px;color:#047857;line-height:1.6;">Tag us on social media and show off your style! We love seeing our community rocking Zomieks designs. 📸</p>
      `, "#f0fdf4", "#10b981")}

      <p style="color:#3b434c;font-size:14px;line-height:1.7;margin:16px 0 4px;">If there's anything wrong with your order, please reach out and we'll make it right.</p>

      ${ctaButton("Order Again", "https://www.zomieks.com", "linear-gradient(135deg,#10b981,#059669)")}
    `),
  };
}

export function sellerNewOrderEmail(sellerName: string, orderRef: string, productName: string, sellerAmount: number, buyerName: string): EmailPayload {
  return {
    to: "",
    subject: `New Order Received — ${orderRef} 💰`,
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">💰</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">Ka-ching! New Order!</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">Someone just bought from your store.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">Hey <strong style="color:#0e1318;">${sellerName || "there"}</strong>! You've got a new paid order. Here are the details:</p>

      <div style="background:linear-gradient(135deg,rgba(16,185,129,0.08),rgba(5,150,105,0.05));border:1px solid rgba(16,185,129,0.2);border-radius:12px;padding:20px 24px;margin:0 0 24px;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="padding:6px 0;font-size:13px;color:#6b7581;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Order</td>
            <td style="padding:6px 0;font-size:14px;color:#0e1318;font-weight:700;text-align:right;font-family:monospace;">${orderRef}</td>
          </tr>
          <tr>
            <td colspan="2" style="padding:2px 0;"><div style="height:1px;background:rgba(16,185,129,0.15);"></div></td>
          </tr>
          <tr>
            <td style="padding:6px 0;font-size:13px;color:#6b7581;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Product</td>
            <td style="padding:6px 0;font-size:14px;color:#0e1318;font-weight:600;text-align:right;">${productName}</td>
          </tr>
          <tr>
            <td colspan="2" style="padding:2px 0;"><div style="height:1px;background:rgba(16,185,129,0.15);"></div></td>
          </tr>
          <tr>
            <td style="padding:6px 0;font-size:13px;color:#6b7581;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Buyer</td>
            <td style="padding:6px 0;font-size:14px;color:#0e1318;text-align:right;">${buyerName || "Anonymous"}</td>
          </tr>
          <tr>
            <td colspan="2" style="padding:8px 0 4px;"><div style="height:1px;background:rgba(16,185,129,0.15);"></div></td>
          </tr>
          <tr>
            <td style="padding:8px 0 0;font-size:15px;font-weight:700;color:#065f46;">Your Earnings</td>
            <td style="padding:8px 0 0;font-size:28px;font-weight:900;color:#10b981;text-align:right;letter-spacing:-1px;">R${sellerAmount.toFixed(2)}</td>
          </tr>
        </table>
      </div>

      <p style="color:#3b434c;font-size:14px;line-height:1.7;margin:0 0 4px;">Your earnings will be reflected in your dashboard wallet. Keep it up — every sale gets you closer to your goals! 🚀</p>

      ${ctaButton("View Dashboard", "https://www.zomieks.com/dashboard", "linear-gradient(135deg,#10b981,#059669)")}
    `),
  };
}

export function orderRefundedEmail(orderRef: string, productName: string, buyerName: string, amount: number, reason: string): EmailPayload {
  return {
    to: "",
    subject: `Refund Processed — ${orderRef}`,
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">↩️</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">Refund Processed</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">Your money is on its way back to you.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">Hi <strong style="color:#0e1318;">${buyerName || "there"}</strong>, your order <strong style="color:#7b2cbf;">${orderRef}</strong> for <strong>${productName}</strong> has been refunded.</p>

      <div style="background:linear-gradient(135deg,rgba(239,68,68,0.06),rgba(220,38,38,0.04));border:1px solid rgba(239,68,68,0.2);border-radius:12px;padding:20px 24px;margin:0 0 24px;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="padding:4px 0;font-size:13px;color:#6b7581;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Refund Amount</td>
            <td style="padding:4px 0;font-size:24px;font-weight:900;color:#ef4444;text-align:right;letter-spacing:-0.5px;">R${amount.toFixed(2)}</td>
          </tr>
          <tr>
            <td colspan="2" style="padding:8px 0 4px;"><div style="height:1px;background:rgba(239,68,68,0.15);"></div></td>
          </tr>
          <tr>
            <td style="padding:4px 0;font-size:13px;color:#6b7581;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Reason</td>
            <td style="padding:4px 0;font-size:14px;color:#0e1318;text-align:right;">${escHtml(reason)}</td>
          </tr>
        </table>
      </div>

      ${infoCard(`
        <p style="margin:0;font-size:13px;color:#78350f;line-height:1.6;"><strong>Processing time:</strong> Refunds typically reflect in your original payment method within <strong>3–7 business days</strong>, depending on your bank.</p>
      `, "#fefce8", "#f59e0b")}

      <p style="color:#3b434c;font-size:14px;line-height:1.7;margin:16px 0 4px;">We're sorry your experience wasn't perfect. If you have any questions, our support team is here to help.</p>

      ${ctaButton("Contact Support", "https://www.zomieks.com/support", "linear-gradient(135deg,#6b7581,#4b5563)")}
    `),
  };
}

/**
 * Post-purchase review request — sent ~5 days after delivery confirmation
 * by the scheduled worker. Each star is a one-click link to the magic-link
 * submission page (`/review/:token?rating=N`) so the buyer can leave a
 * one-tap review without typing anything.
 *
 * Intentionally short and low-pressure — the goal is review volume from
 * happy customers, not pressure to write long copy.
 */
export function reviewRequestEmail(
  buyerName: string,
  productName: string,
  productImageUrl: string | null,
  reviewUrl: string,
): EmailPayload {
  // One row of five clickable stars, each preselects a rating in the URL.
  // Inline-style ulinks keep this rendering correctly in Gmail / Outlook.
  const starsRow = [1, 2, 3, 4, 5]
    .map((n) => `
      <a href="${reviewUrl}?rating=${n}" style="display:inline-block;text-decoration:none;color:#fbbf24;font-size:36px;line-height:1;padding:0 4px;">★</a>
    `)
    .join("");

  return {
    to: "",
    subject: `How's your ${productName}? Leave a quick review ⭐`,
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">⭐</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">How was it?</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">A 30-second review helps the maker — and other shoppers.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">Hey <strong style="color:#0e1318;">${buyerName || "there"}</strong>! Your <strong>${productName}</strong> should have arrived a few days ago. We'd love to hear how it's holding up.</p>

      ${productImageUrl ? `
        <div style="text-align:center;margin:24px 0;">
          <img src="${productImageUrl}" alt="${productName}" width="240" height="288" style="max-width:240px;width:100%;height:auto;border-radius:12px;border:1px solid #e9d5ff;" />
        </div>
      ` : ""}

      <div style="text-align:center;margin:24px 0;">
        <p style="margin:0 0 8px;font-size:12px;font-weight:700;color:#6b7581;text-transform:uppercase;letter-spacing:0.5px;">Tap a star to start</p>
        <div>${starsRow}</div>
      </div>

      ${ctaButton("Write a full review", reviewUrl, "linear-gradient(135deg,#7b2cbf,#5b1d99)")}

      ${infoCard(`
        <p style="margin:0;font-size:13px;color:#475569;line-height:1.6;">Your review will appear with a <strong>verified purchase</strong> badge so other shoppers know it's the real deal.</p>
      `, "#f8fafc", "#cbd5e1")}
    `),
  };
}

export function withdrawalProcessedEmail(name: string, amount: number): EmailPayload {
  return {
    to: "",
    subject: "Withdrawal Processed — Zomieks 💸",
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">💸</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">Withdrawal Processed!</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">Your earnings are on the way.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">Hey <strong style="color:#0e1318;">${name}</strong>! Your withdrawal has been approved and processed. Here's what's happening:</p>

      <div style="background:linear-gradient(135deg,rgba(16,185,129,0.08),rgba(5,150,105,0.05));border:1px solid rgba(16,185,129,0.2);border-radius:12px;padding:24px;margin:0 0 24px;text-align:center;">
        <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#065f46;text-transform:uppercase;letter-spacing:0.5px;">Amount Withdrawn</p>
        <p style="margin:0;font-size:40px;font-weight:900;color:#10b981;letter-spacing:-1px;">R${amount.toFixed(2)}</p>
      </div>

      ${infoCard(`
        <p style="margin:0 0 4px;font-size:14px;font-weight:700;color:#92400e;">⏱ Processing Time</p>
        <p style="margin:0;font-size:13px;color:#78350f;line-height:1.6;">Funds typically arrive in your bank account within <strong>1–3 business days</strong>, depending on your bank.</p>
      `, "#fefce8", "#f59e0b")}

      <p style="color:#3b434c;font-size:14px;line-height:1.7;margin:16px 0 4px;">Keep hustling — your next sale is just around the corner! 💜</p>

      ${ctaButton("View My Finances", "https://www.zomieks.com/dashboard/finances", "linear-gradient(135deg,#10b981,#059669)")}
    `),
  };
}

export function subscriptionExpiringEmail(name: string, daysLeft: number): EmailPayload {
  const isUrgent = daysLeft <= 1;
  const urgencyText = isUrgent ? "expires tomorrow!" : `expires in ${daysLeft} days`;
  return {
    to: "",
    subject: `Your Pro Plan ${isUrgent ? "Expires Tomorrow!" : `Expires in ${daysLeft} Days`} — Zomieks`,
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">${isUrgent ? "🚨" : "⚠️"}</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">Pro Plan ${isUrgent ? "Expiring Tomorrow!" : "Expiring Soon"}</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">Don't let your features go dark.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">Hey <strong style="color:#0e1318;">${name}</strong>, your Zomieks Pro plan <strong style="color:#f59e0b;">${urgencyText}</strong>. Renew now to keep all your Pro features running.</p>

      ${infoCard(`
        <p style="margin:0 0 12px;font-size:14px;font-weight:700;color:#92400e;">What you'll lose without Pro:</p>
        <table cellpadding="0" cellspacing="0" border="0">
          <tr><td style="padding:4px 0;font-size:13px;color:#78350f;">❌&nbsp;&nbsp;200 products &amp; designs (back to 5)</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#78350f;">❌&nbsp;&nbsp;Premium themes revert to free theme</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#78350f;">❌&nbsp;&nbsp;"Powered by Zomieks" branding returns</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#78350f;">❌&nbsp;&nbsp;SEO tools &amp; enhanced analytics</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#78350f;">❌&nbsp;&nbsp;200 free AI credits/month</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#78350f;">❌&nbsp;&nbsp;Custom domain &amp; email notifications</td></tr>
        </table>
        <p style="margin:12px 0 0;font-size:12px;color:#92400e;font-style:italic;">Products beyond 5 will be saved as drafts (not deleted). Your premium theme config is preserved for when you renew.</p>
      `, "#fefce8", "#f59e0b")}

      ${infoCard(`
        <p style="margin:0 0 12px;font-size:14px;font-weight:700;color:#5a189a;">What you keep with Pro:</p>
        <table cellpadding="0" cellspacing="0" border="0">
          <tr><td style="padding:4px 0;font-size:13px;color:#6b21a8;">✅&nbsp;&nbsp;Unlimited products &amp; designs</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#6b21a8;">✅&nbsp;&nbsp;White-label storefront (no Zomieks branding)</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#6b21a8;">✅&nbsp;&nbsp;Full SEO, analytics &amp; custom domain</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#6b21a8;">✅&nbsp;&nbsp;Priority support</td></tr>
        </table>
      `, "rgba(123,44,191,0.06)", "#7b2cbf")}

      ${ctaButton(`Renew Pro Now ${isUrgent ? "— Before It's Too Late!" : ""}`, "https://www.zomieks.com/dashboard/settings")}
    `, isUrgent ? "linear-gradient(135deg,#b45309 0%,#d97706 100%)" : undefined),
  };
}

export function subscriptionExpiredEmail(name: string, autoDraftedCount?: number): EmailPayload {
  const draftNote = autoDraftedCount && autoDraftedCount > 0
    ? `<p style="color:#3b434c;font-size:14px;line-height:1.7;margin:0 0 20px;">We've automatically saved <strong>${autoDraftedCount} product${autoDraftedCount > 1 ? "s" : ""}</strong> as drafts to fit the free plan's 5-product limit. <strong>All your designs, data, and theme settings are preserved</strong> — renew Pro to instantly republish everything.</p>`
    : "";
  return {
    to: "",
    subject: "Your Pro Plan Has Expired — Zomieks",
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">😔</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">Pro Plan Expired</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">Your account has been moved to the free plan.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">Hi <strong style="color:#0e1318;">${name}</strong>, your Zomieks Pro plan has expired. We've downgraded your account to the free tier — but all your data and designs are safe!</p>

      ${draftNote}

      ${infoCard(`
        <p style="margin:0 0 12px;font-size:14px;font-weight:700;color:#991b1b;">What's changed:</p>
        <table cellpadding="0" cellspacing="0" border="0">
          <tr><td style="padding:4px 0;font-size:13px;color:#7f1d1d;">• Products limited to 5 (excess saved as drafts)</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#7f1d1d;">• Premium theme reverted to free theme (config saved)</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#7f1d1d;">• Custom domain temporarily paused</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#7f1d1d;">• "Powered by Zomieks" branding visible</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#7f1d1d;">• No analytics, AI credits, or email notifications</td></tr>
        </table>
      `, "#fef2f2", "#ef4444")}

      ${infoCard(`
        <p style="margin:0;font-size:14px;font-weight:700;color:#065f46;">Everything is saved &amp; waiting for you:</p>
        <p style="margin:6px 0 0;font-size:13px;color:#047857;line-height:1.6;">Your premium theme, storefront design, all products, and designs are safely preserved. Renew Pro and everything will be restored instantly — no rebuilding required.</p>
      `, "#f0fdf4", "#10b981")}

      ${ctaButton("Renew Pro — Restore Everything", "https://www.zomieks.com/dashboard/settings")}

      ${divider}
      <p style="color:#9ca3af;font-size:13px;text-align:center;margin:0;">Your store is still live via its Zomieks URL. <a href="https://www.zomieks.com/support" style="color:#7b2cbf;text-decoration:none;font-weight:600;">Contact us</a> if you need help.</p>
    `, "linear-gradient(135deg,#6b7581 0%,#4b5563 100%)"),
  };
}

export function subscriptionRenewedEmail(name: string, billingCycle: string, amount: number, restoredCount?: number): EmailPayload {
  const restoredNote = restoredCount && restoredCount > 0
    ? infoCard(
        '<p style="margin:0;font-size:14px;font-weight:700;color:#065f46;">Restored automatically:</p>' +
        '<p style="margin:6px 0 0;font-size:13px;color:#047857;line-height:1.6;"><strong>' + restoredCount + " product" + (restoredCount > 1 ? "s" : "") + "</strong> republished, premium theme restored, and custom domain re-enabled. Everything is back to how you left it!</p>",
        "#f0fdf4", "#10b981",
      )
    : "";
  return {
    to: "",
    subject: "Pro Plan Renewed — Welcome Back! 🎊",
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">🎊</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">Pro Plan Renewed!</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">All your Pro features are back and better than ever.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">Hey <strong style="color:#0e1318;">${name}</strong>! Your Zomieks Pro plan has been successfully renewed. You're all set to keep building your brand! 💜</p>

      ${restoredNote}

      <div style="background:linear-gradient(135deg,rgba(123,44,191,0.08),rgba(99,102,241,0.06));border:1px solid rgba(123,44,191,0.15);border-radius:12px;padding:20px 24px;margin:0 0 24px;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="padding:4px 0;font-size:13px;color:#6b7581;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Plan</td>
            <td style="padding:4px 0;font-size:14px;color:#0e1318;font-weight:700;text-align:right;">Pro (${billingCycle})</td>
          </tr>
          <tr>
            <td colspan="2" style="padding:2px 0;"><div style="height:1px;background:rgba(123,44,191,0.1);"></div></td>
          </tr>
          <tr>
            <td style="padding:8px 0 0;font-size:13px;color:#6b7581;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Amount Charged</td>
            <td style="padding:8px 0 0;font-size:24px;font-weight:900;color:#7b2cbf;text-align:right;letter-spacing:-0.5px;">R${amount.toFixed(2)}</td>
          </tr>
        </table>
      </div>

      ${infoCard(`
        <p style="margin:0 0 10px;font-size:14px;font-weight:700;color:#5a189a;">Pro Features Now Active:</p>
        <table cellpadding="0" cellspacing="0" border="0">
          <tr><td style="padding:4px 0;font-size:13px;color:#6b21a8;">✅&nbsp;&nbsp;Unlimited products &amp; designs</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#6b21a8;">✅&nbsp;&nbsp;Premium themes &amp; AI image generation</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#6b21a8;">✅&nbsp;&nbsp;Advanced analytics &amp; SEO tools</td></tr>
          <tr><td style="padding:4px 0;font-size:13px;color:#6b21a8;">✅&nbsp;&nbsp;Custom domain &amp; priority support</td></tr>
        </table>
      `, "rgba(123,44,191,0.06)", "#7b2cbf")}

      ${ctaButton("Go to My Dashboard", "https://www.zomieks.com/dashboard")}
    `),
  };
}

export function competitionEntryEmail(name: string, competitionTitle: string, endDate: string): EmailPayload {
  return {
    to: "",
    subject: `You're In! — ${competitionTitle} 🏆`,
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">🏆</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">You're In!</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">Your competition entry has been confirmed.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 8px;">Hey <strong style="color:#0e1318;">${name}</strong>! 🎉</p>
      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">You're officially entered into <strong style="color:#7b2cbf;">${competitionTitle}</strong>! Now let's boost your chances of winning:</p>

      ${infoCard(`
        <p style="margin:0 0 12px;font-size:14px;font-weight:700;color:#5a189a;">How to Earn More Entries:</p>
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="padding:6px 0;vertical-align:top;">
              <div style="display:inline-block;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;font-weight:700;font-size:11px;border-radius:6px;padding:2px 8px;margin-right:10px;white-space:nowrap;">+1 ENTRY</div>
              <span style="font-size:13px;color:#3b434c;">Upload your design &amp; publish a product</span>
            </td>
          </tr>
          <tr>
            <td style="padding:6px 0;vertical-align:top;">
              <div style="display:inline-block;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;font-weight:700;font-size:11px;border-radius:6px;padding:2px 8px;margin-right:10px;white-space:nowrap;">+1 ENTRY</div>
              <span style="font-size:13px;color:#3b434c;">Complete your storefront profile</span>
            </td>
          </tr>
          <tr>
            <td style="padding:6px 0;vertical-align:top;">
              <div style="display:inline-block;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;font-weight:700;font-size:11px;border-radius:6px;padding:2px 8px;margin-right:10px;white-space:nowrap;">+3 ENTRIES</div>
              <span style="font-size:13px;color:#3b434c;">Get 3 referrals with your link</span>
            </td>
          </tr>
          <tr>
            <td style="padding:6px 0;vertical-align:top;">
              <div style="display:inline-block;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;font-weight:700;font-size:11px;border-radius:6px;padding:2px 8px;margin-right:10px;white-space:nowrap;">+1 ENTRY</div>
              <span style="font-size:13px;color:#3b434c;">Share your store on social media</span>
            </td>
          </tr>
          <tr>
            <td style="padding:6px 0;vertical-align:top;">
              <div style="display:inline-block;background:linear-gradient(135deg,#f59e0b,#d97706);color:white;font-weight:700;font-size:11px;border-radius:6px;padding:2px 8px;margin-right:10px;white-space:nowrap;">2x MULT</div>
              <span style="font-size:13px;color:#3b434c;">Make your first sale for a 2× multiplier!</span>
            </td>
          </tr>
        </table>
      `, "rgba(123,44,191,0.06)", "#7b2cbf")}

      <div style="text-align:center;margin:20px 0 0;">
        <p style="margin:0;font-size:13px;font-weight:700;color:#6b7581;text-transform:uppercase;letter-spacing:0.5px;">Competition Closes</p>
        <p style="margin:4px 0 0;font-size:20px;font-weight:800;color:#0e1318;">${endDate}</p>
      </div>

      ${ctaButton("View My Progress", "https://www.zomieks.com/dashboard")}
    `, "linear-gradient(135deg, #7b2cbf 0%, #a651e8 50%, #6366f1 100%)"),
  };
}

export function competitionWonEmail(name: string, place: string, prize: number, competitionTitle: string): EmailPayload {
  const placeEmoji: Record<string, string> = { "1st": "🥇", "2nd": "🥈", "3rd": "🥉" };
  const placeGradient: Record<string, string> = {
    "1st": "linear-gradient(135deg, #d97706 0%, #f59e0b 100%)",
    "2nd": "linear-gradient(135deg, #6b7280 0%, #9ca3af 100%)",
    "3rd": "linear-gradient(135deg, #92400e 0%, #b45309 100%)",
  };
  const badge = placeEmoji[place] || "🏆";
  const headerGradient = placeGradient[place] || "linear-gradient(135deg, #7b2cbf 0%, #6366f1 100%)";

  return {
    to: "",
    subject: `YOU WON ${place.toUpperCase()} PLACE! ${badge} — ${competitionTitle}`,
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:64px;line-height:1;margin-bottom:16px;">${badge}</div>
        <h1 style="margin:0 0 10px;font-size:28px;font-weight:900;color:#0e1318;letter-spacing:-1px;">You Won ${place} Place!</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">Congratulations, champion!</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 8px;">Hey <strong style="color:#0e1318;">${name}</strong>! 🎊</p>
      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">Incredible news — you've won <strong style="color:#7b2cbf;">${place} place</strong> in the <strong>${competitionTitle}</strong> competition. Your hard work and creativity paid off!</p>

      <div style="background:linear-gradient(135deg,rgba(16,185,129,0.1),rgba(5,150,105,0.06));border:1px solid rgba(16,185,129,0.25);border-radius:12px;padding:24px;margin:0 0 24px;text-align:center;">
        <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#065f46;text-transform:uppercase;letter-spacing:0.5px;">Your Prize</p>
        <p style="margin:0 0 8px;font-size:48px;font-weight:900;color:#10b981;letter-spacing:-2px;">R${prize.toFixed(2)}</p>
        <p style="margin:0;font-size:13px;color:#047857;">Added to your Zomieks wallet — ready to withdraw!</p>
      </div>

      ${infoCard(`
        <p style="margin:0;font-size:14px;font-weight:700;color:#5a189a;">Keep the momentum going! 🚀</p>
        <p style="margin:6px 0 0;font-size:13px;color:#6b7581;line-height:1.6;">We'll be running more competitions — stay active, keep designing, and you could win again. Share your win and inspire others in the Zomieks community!</p>
      `, "rgba(123,44,191,0.06)", "#7b2cbf")}

      ${ctaButton("Withdraw My Prize", "https://www.zomieks.com/dashboard/finances", "linear-gradient(135deg,#10b981,#059669)")}
    `, headerGradient),
  };
}

export function partnerOrderAssignedEmail(partnerName: string, orderRef: string, productName: string, quantity: number, tshirtColor: string, tshirtSize: string): EmailPayload {
  return {
    to: "",
    subject: `New Order Assigned — ${orderRef}`,
    html: baseTemplate(`
      <div style="text-align:center;margin-bottom:32px;">
        <div style="font-size:52px;line-height:1;margin-bottom:16px;">🖨️</div>
        <h1 style="margin:0 0 10px;font-size:26px;font-weight:800;color:#0e1318;letter-spacing:-0.5px;">New Print Order!</h1>
        <p style="margin:0;font-size:15px;color:#6b7581;">A new order has been assigned to you.</p>
      </div>

      <p style="color:#3b434c;font-size:15px;line-height:1.7;margin:0 0 20px;">Hey <strong style="color:#0e1318;">${escHtml(partnerName || "Partner")}</strong>, you have a new print order ready for production:</p>

      <div style="background:linear-gradient(135deg,rgba(99,102,241,0.08),rgba(67,56,202,0.05));border:1px solid rgba(99,102,241,0.2);border-radius:12px;padding:20px 24px;margin:0 0 24px;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="padding:6px 0;font-size:13px;color:#6b7581;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Order</td>
            <td style="padding:6px 0;font-size:14px;color:#0e1318;font-weight:700;text-align:right;font-family:monospace;">${orderRef}</td>
          </tr>
          <tr><td colspan="2" style="padding:2px 0;"><div style="height:1px;background:rgba(99,102,241,0.15);"></div></td></tr>
          <tr>
            <td style="padding:6px 0;font-size:13px;color:#6b7581;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Product</td>
            <td style="padding:6px 0;font-size:14px;color:#0e1318;font-weight:600;text-align:right;">${productName}</td>
          </tr>
          <tr><td colspan="2" style="padding:2px 0;"><div style="height:1px;background:rgba(99,102,241,0.15);"></div></td></tr>
          <tr>
            <td style="padding:6px 0;font-size:13px;color:#6b7581;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Quantity</td>
            <td style="padding:6px 0;font-size:14px;color:#0e1318;font-weight:700;text-align:right;">${quantity}x</td>
          </tr>
          <tr><td colspan="2" style="padding:2px 0;"><div style="height:1px;background:rgba(99,102,241,0.15);"></div></td></tr>
          <tr>
            <td style="padding:6px 0;font-size:13px;color:#6b7581;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Color / Size</td>
            <td style="padding:6px 0;font-size:14px;color:#0e1318;text-align:right;">${escHtml(tshirtColor)} / ${escHtml(tshirtSize)}</td>
          </tr>
        </table>
      </div>

      <p style="color:#3b434c;font-size:14px;line-height:1.7;margin:0 0 4px;">Log in to your Partner Portal to accept this order and download the print files.</p>

      ${ctaButton("View Order", "https://www.zomieks.com/partner/dashboard/orders", "linear-gradient(135deg,#4338ca,#6366f1)")}
    `),
  };
}
