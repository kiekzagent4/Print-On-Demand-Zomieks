/**
 * Email service for Zomieks platform.
 * Uses Resend API for transactional email delivery.
 * Falls back to logging when RESEND_API_KEY is not configured.
 */

const RESEND_API_URL = "https://api.resend.com/emails";
const FROM_EMAIL = "Zomieks <info@zomieks.com>";

interface EmailPayload {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail(
  payload: EmailPayload,
  resendApiKey?: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!resendApiKey) {
    console.log(`[EMAIL] (no API key) Would send to ${payload.to}: ${payload.subject}`);
    return { ok: true };
  }

  try {
    const res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error("[EMAIL] Resend error:", err);
      return { ok: false, error: err };
    }
    return { ok: true };
  } catch (err) {
    console.error("[EMAIL] Send failed:", err);
    return { ok: false, error: String(err) };
  }
}

/* ---- Template Helpers ---- */

function baseTemplate(content: string): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;font-family:Inter,system-ui,sans-serif;background:#f8f9fa;">
  <div style="max-width:560px;margin:0 auto;padding:40px 20px;">
    <div style="text-align:center;margin-bottom:32px;">
      <span style="font-size:1.5rem;font-weight:800;background:linear-gradient(135deg,#7b2cbf,#6366f1);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">Zomieks</span>
    </div>
    <div style="background:white;border-radius:12px;padding:32px;box-shadow:0 2px 8px rgba(0,0,0,0.06);">
      ${content}
    </div>
    <div style="text-align:center;margin-top:24px;font-size:0.75rem;color:#9ca3af;">
      <p>Zomieks — South Africa's Print-on-Demand Platform</p>
    </div>
  </div>
</body>
</html>`;
}

export function orderConfirmationEmail(orderRef: string, productName: string, total: number, buyerName: string): EmailPayload {
  return {
    to: "",  // caller sets this
    subject: `Order Confirmed — ${orderRef}`,
    html: baseTemplate(`
      <h2 style="margin:0 0 16px;color:#1a1a2e;">Order Confirmed!</h2>
      <p style="color:#4b5563;">Hi ${buyerName || "there"},</p>
      <p style="color:#4b5563;">Your order <strong>${orderRef}</strong> has been placed successfully.</p>
      <div style="background:#f8f9fa;border-radius:8px;padding:16px;margin:20px 0;">
        <p style="margin:0;font-weight:600;color:#1a1a2e;">${productName}</p>
        <p style="margin:4px 0 0;font-size:1.25rem;font-weight:800;color:#7b2cbf;">R${total.toFixed(2)}</p>
      </div>
      <p style="color:#4b5563;">We'll start working on your order right away. You can track your order using the reference above.</p>
      <a href="https://zomieks.co.za/track-order?ref=${orderRef}" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;border-radius:8px;text-decoration:none;font-weight:600;margin-top:12px;">Track Order</a>
    `),
  };
}

export function welcomeEmail(name: string): EmailPayload {
  return {
    to: "",
    subject: "Welcome to Zomieks!",
    html: baseTemplate(`
      <h2 style="margin:0 0 16px;color:#1a1a2e;">Welcome to Zomieks!</h2>
      <p style="color:#4b5563;">Hi ${name},</p>
      <p style="color:#4b5563;">Your seller account has been created. You're ready to start designing and selling custom t-shirts!</p>
      <div style="margin:24px 0;">
        <p style="font-weight:600;color:#1a1a2e;">Next steps:</p>
        <ol style="color:#4b5563;padding-left:20px;">
          <li>Design your first product</li>
          <li>Set your markup price</li>
          <li>Share your store link</li>
        </ol>
      </div>
      <a href="https://zomieks.co.za/dashboard" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;border-radius:8px;text-decoration:none;font-weight:600;">Go to Dashboard</a>
    `),
  };
}

export function passwordResetEmail(name: string, resetUrl: string): EmailPayload {
  return {
    to: "",
    subject: "Reset Your Password — Zomieks",
    html: baseTemplate(`
      <h2 style="margin:0 0 16px;color:#1a1a2e;">Password Reset</h2>
      <p style="color:#4b5563;">Hi ${name},</p>
      <p style="color:#4b5563;">We received a request to reset your password. Click the button below to set a new one.</p>
      <a href="${resetUrl}" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;border-radius:8px;text-decoration:none;font-weight:600;margin:20px 0;">Reset Password</a>
      <p style="color:#9ca3af;font-size:0.85rem;">This link expires in 1 hour. If you didn't request this, you can safely ignore this email.</p>
    `),
  };
}

export function withdrawalProcessedEmail(name: string, amount: number): EmailPayload {
  return {
    to: "",
    subject: "Withdrawal Processed — Zomieks",
    html: baseTemplate(`
      <h2 style="margin:0 0 16px;color:#1a1a2e;">Withdrawal Processed</h2>
      <p style="color:#4b5563;">Hi ${name},</p>
      <p style="color:#4b5563;">Your withdrawal of <strong>R${amount.toFixed(2)}</strong> has been processed and should arrive in your bank account within 1-3 business days.</p>
      <a href="https://zomieks.co.za/dashboard/finances" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;border-radius:8px;text-decoration:none;font-weight:600;margin-top:12px;">View Finances</a>
    `),
  };
}

export function orderPrintingEmail(orderRef: string, productName: string, buyerName: string): EmailPayload {
  return {
    to: "",
    subject: `Your Order is Being Printed — ${orderRef}`,
    html: baseTemplate(`
      <h2 style="margin:0 0 16px;color:#1a1a2e;">Your Order is Being Printed!</h2>
      <p style="color:#4b5563;">Hi ${buyerName || "there"},</p>
      <p style="color:#4b5563;">Great news! Your order <strong>${orderRef}</strong> for <strong>${productName}</strong> is now being printed.</p>
      <p style="color:#4b5563;">We'll notify you again once it's shipped.</p>
      <a href="https://zomieks.co.za/track-order?ref=${orderRef}" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;border-radius:8px;text-decoration:none;font-weight:600;margin-top:12px;">Track Order</a>
    `),
  };
}

export function orderShippedEmail(orderRef: string, productName: string, buyerName: string, trackingNumber?: string, courier?: string): EmailPayload {
  const trackingInfo = trackingNumber
    ? `<div style="background:#f8f9fa;border-radius:8px;padding:16px;margin:20px 0;">
        <p style="margin:0;font-weight:600;color:#1a1a2e;">Tracking Details</p>
        ${courier ? `<p style="margin:4px 0 0;color:#4b5563;">Courier: <strong>${courier}</strong></p>` : ""}
        <p style="margin:4px 0 0;color:#4b5563;">Tracking Number: <strong>${trackingNumber}</strong></p>
      </div>`
    : "";
  return {
    to: "",
    subject: `Your Order Has Shipped — ${orderRef}`,
    html: baseTemplate(`
      <h2 style="margin:0 0 16px;color:#1a1a2e;">Your Order Has Shipped!</h2>
      <p style="color:#4b5563;">Hi ${buyerName || "there"},</p>
      <p style="color:#4b5563;">Your order <strong>${orderRef}</strong> for <strong>${productName}</strong> is on its way!</p>
      ${trackingInfo}
      <p style="color:#4b5563;">You should receive it within 3-5 business days.</p>
      <a href="https://zomieks.co.za/track-order?ref=${orderRef}" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;border-radius:8px;text-decoration:none;font-weight:600;margin-top:12px;">Track Order</a>
    `),
  };
}

export function orderDeliveredEmail(orderRef: string, productName: string, buyerName: string): EmailPayload {
  return {
    to: "",
    subject: `Your Order Has Been Delivered — ${orderRef}`,
    html: baseTemplate(`
      <h2 style="margin:0 0 16px;color:#1a1a2e;">Your Order Has Been Delivered!</h2>
      <p style="color:#4b5563;">Hi ${buyerName || "there"},</p>
      <p style="color:#4b5563;">Your order <strong>${orderRef}</strong> for <strong>${productName}</strong> has been delivered.</p>
      <p style="color:#4b5563;">We hope you love it! If you have any issues, please don't hesitate to reach out.</p>
    `),
  };
}

export function sellerNewOrderEmail(sellerName: string, orderRef: string, productName: string, sellerAmount: number, buyerName: string): EmailPayload {
  return {
    to: "",
    subject: `New Order Received — ${orderRef}`,
    html: baseTemplate(`
      <h2 style="margin:0 0 16px;color:#1a1a2e;">New Order!</h2>
      <p style="color:#4b5563;">Hi ${sellerName || "there"},</p>
      <p style="color:#4b5563;">You just received a new paid order!</p>
      <div style="background:#f0fdf4;border-radius:8px;padding:16px;margin:20px 0;">
        <p style="margin:0;font-weight:600;color:#1a1a2e;">Order: ${orderRef}</p>
        <p style="margin:4px 0 0;color:#4b5563;">Product: <strong>${productName}</strong></p>
        <p style="margin:4px 0 0;color:#4b5563;">Buyer: ${buyerName || "Anonymous"}</p>
        <p style="margin:8px 0 0;font-size:1.25rem;font-weight:800;color:#10b981;">You earn: R${sellerAmount.toFixed(2)}</p>
      </div>
      <p style="color:#4b5563;">Log in to your dashboard to manage this order.</p>
      <a href="https://zomieks.co.za/dashboard" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;border-radius:8px;text-decoration:none;font-weight:600;margin-top:12px;">View Dashboard</a>
    `),
  };
}

export function orderRefundedEmail(orderRef: string, productName: string, buyerName: string, amount: number, reason: string): EmailPayload {
  return {
    to: "",
    subject: `Your Order Has Been Refunded — ${orderRef}`,
    html: baseTemplate(`
      <h2 style="margin:0 0 16px;color:#1a1a2e;">Order Refunded</h2>
      <p style="color:#4b5563;">Hi ${buyerName || "there"},</p>
      <p style="color:#4b5563;">Your order <strong>${orderRef}</strong> for <strong>${productName}</strong> has been refunded.</p>
      <div style="background:#fef2f2;border-radius:8px;padding:16px;margin:20px 0;">
        <p style="margin:0;font-weight:600;color:#991b1b;">Refund Amount: R${amount.toFixed(2)}</p>
        <p style="margin:4px 0 0;color:#7f1d1d;">Reason: ${reason}</p>
      </div>
      <p style="color:#4b5563;">The refund will be processed back to your original payment method.</p>
    `),
  };
}

export function subscriptionExpiringEmail(name: string, daysLeft: number): EmailPayload {
  const urgency = daysLeft <= 1 ? "expires tomorrow" : `expires in ${daysLeft} days`;
  return {
    to: "",
    subject: `Your Pro Plan ${daysLeft <= 1 ? "Expires Tomorrow" : `Expires in ${daysLeft} Days`} — Zomieks`,
    html: baseTemplate(`
      <h2 style="margin:0 0 16px;color:#1a1a2e;">Pro Plan ${daysLeft <= 1 ? "Expiring Tomorrow!" : "Expiring Soon"}</h2>
      <p style="color:#4b5563;">Hi ${name},</p>
      <p style="color:#4b5563;">Your Zomieks Pro plan <strong>${urgency}</strong>.</p>
      <div style="background:#fefce8;border-radius:8px;padding:16px;margin:20px 0;border-left:4px solid #f59e0b;">
        <p style="margin:0;font-weight:600;color:#92400e;">What you'll lose:</p>
        <ul style="color:#78350f;padding-left:20px;margin:8px 0 0;">
          <li>Up to 200 products & designs (limited to 5)</li>
          <li>"Powered by Zomieks" branding returns</li>
          <li>SEO tools</li>
          <li>Enhanced analytics</li>
          <li>Email order notifications</li>
          <li>Custom domain support</li>
        </ul>
      </div>
      <a href="https://zomieks.co.za/dashboard/settings" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;border-radius:8px;text-decoration:none;font-weight:600;margin-top:12px;">Renew Now</a>
    `),
  };
}

export function subscriptionExpiredEmail(name: string): EmailPayload {
  return {
    to: "",
    subject: "Your Pro Plan Has Expired — Zomieks",
    html: baseTemplate(`
      <h2 style="margin:0 0 16px;color:#1a1a2e;">Pro Plan Expired</h2>
      <p style="color:#4b5563;">Hi ${name},</p>
      <p style="color:#4b5563;">Your Zomieks Pro plan has <strong>expired</strong>. Your account has been downgraded to the free plan.</p>
      <div style="background:#fef2f2;border-radius:8px;padding:16px;margin:20px 0;border-left:4px solid #ef4444;">
        <p style="margin:0;font-weight:600;color:#991b1b;">Your store is now limited to:</p>
        <ul style="color:#7f1d1d;padding-left:20px;margin:8px 0 0;">
          <li>5 products & designs</li>
          <li>"Powered by Zomieks" branding visible</li>
          <li>No SEO tools, analytics, or custom domain</li>
        </ul>
      </div>
      <p style="color:#4b5563;">Renew your Pro plan to restore all your features instantly.</p>
      <a href="https://zomieks.co.za/dashboard/settings" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;border-radius:8px;text-decoration:none;font-weight:600;margin-top:12px;">Renew Pro Plan</a>
    `),
  };
}

export function competitionEntryEmail(name: string, competitionTitle: string, endDate: string): EmailPayload {
  return {
    to: "",
    subject: `You're In! — ${competitionTitle}`,
    html: baseTemplate(`
      <h2 style="margin:0 0 16px;color:#1a1a2e;">You've Entered the Competition!</h2>
      <p style="color:#4b5563;">Hi ${name},</p>
      <p style="color:#4b5563;">You're officially entered into <strong>${competitionTitle}</strong>!</p>
      <div style="background:#f5f3ff;border-radius:8px;padding:16px;margin:20px 0;border-left:4px solid #7b2cbf;">
        <p style="margin:0;font-weight:600;color:#4c1d95;">How to boost your chances:</p>
        <ul style="color:#5b21b6;padding-left:20px;margin:8px 0 0;">
          <li>Upload your design & list a published product</li>
          <li>Complete your storefront profile</li>
          <li>Get 3+ referrals for bonus entries</li>
          <li>Share on social media for an extra entry</li>
          <li>Make your first sale for a 2× entry multiplier</li>
        </ul>
      </div>
      <p style="color:#6b7280;font-size:0.875rem;">Competition closes: <strong>${endDate}</strong></p>
      <a href="https://zomieks.co.za/dashboard" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;border-radius:8px;text-decoration:none;font-weight:600;margin-top:12px;">View My Progress</a>
    `),
  };
}

export function competitionWonEmail(name: string, place: string, prize: number, competitionTitle: string): EmailPayload {
  const placeEmoji: Record<string, string> = { "1st": "🥇", "2nd": "🥈", "3rd": "🥉" };
  const badge = placeEmoji[place] || "🏆";
  return {
    to: "",
    subject: `Congratulations — You Won ${place} Place!`,
    html: baseTemplate(`
      <h2 style="margin:0 0 16px;color:#1a1a2e;">${badge} You Won ${place} Place!</h2>
      <p style="color:#4b5563;">Hi ${name},</p>
      <p style="color:#4b5563;">Amazing news — you've won <strong>${place} place</strong> in <strong>${competitionTitle}</strong>!</p>
      <div style="background:#f0fdf4;border-radius:8px;padding:16px;margin:20px 0;border-left:4px solid #10b981;">
        <p style="margin:0;font-size:1.5rem;font-weight:800;color:#065f46;">R${prize.toFixed(2)} Prize</p>
        <p style="margin:8px 0 0;color:#047857;">Your prize has been added to your Zomieks wallet and is available for withdrawal.</p>
      </div>
      <p style="color:#4b5563;">Keep designing and competing — we'll be running more competitions!</p>
      <a href="https://zomieks.co.za/dashboard/finances" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;border-radius:8px;text-decoration:none;font-weight:600;margin-top:12px;">View My Wallet</a>
    `),
  };
}

export function subscriptionRenewedEmail(name: string, billingCycle: string, amount: number): EmailPayload {
  return {
    to: "",
    subject: "Pro Plan Renewed — Zomieks",
    html: baseTemplate(`
      <h2 style="margin:0 0 16px;color:#1a1a2e;">Pro Plan Renewed!</h2>
      <p style="color:#4b5563;">Hi ${name},</p>
      <p style="color:#4b5563;">Your Zomieks Pro plan has been successfully renewed.</p>
      <div style="background:#f0fdf4;border-radius:8px;padding:16px;margin:20px 0;">
        <p style="margin:0;font-weight:600;color:#166534;">Plan: Pro (${billingCycle})</p>
        <p style="margin:4px 0 0;color:#166534;">Amount: R${amount.toFixed(2)}</p>
      </div>
      <p style="color:#4b5563;">All your Pro features are active. Keep building your brand!</p>
      <a href="https://zomieks.co.za/dashboard" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#7b2cbf,#6366f1);color:white;border-radius:8px;text-decoration:none;font-weight:600;margin-top:12px;">Go to Dashboard</a>
    `),
  };
}
