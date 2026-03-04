import { useEffect, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { motion } from "framer-motion";

type PolicyType = "privacy" | "terms" | "refund";

const TITLES: Record<PolicyType, string> = {
  privacy: "Privacy Policy",
  terms: "Terms & Conditions",
  refund: "Refund Policy",
};

const LAST_UPDATED = "1 July 2025";

/* ------------------------------------------------------------------ */
/*  Comprehensive Legal Content                                        */
/* ------------------------------------------------------------------ */

function getPrivacyContent(): JSX.Element {
  return (
    <>
      <p><strong>Effective Date:</strong> {LAST_UPDATED}</p>
      <p>
        Zomieks (Pty) Ltd ("Zomieks", "we", "our", or "us") is committed to protecting the privacy and personal information of our users in accordance with the Protection of Personal Information Act, 2013 (POPIA) and other applicable South African legislation. This Privacy Policy explains how we collect, use, store, share, and protect your personal information when you use our website, platform, and services (collectively, the "Services").
      </p>

      <h2>1. Information We Collect</h2>
      <h3>1.1 Personal Information You Provide</h3>
      <p>When you register for an account, create a store, or use our Services, we may collect:</p>
      <ul>
        <li>Full name and surname</li>
        <li>Email address</li>
        <li>Password (stored in hashed form only)</li>
        <li>Store name and URL slug</li>
        <li>Banking and payment information for seller payouts</li>
        <li>South African identity information for KYC (Know Your Customer) verification</li>
        <li>Contact details including phone number (where voluntarily provided)</li>
      </ul>

      <h3>1.2 Information Collected Automatically</h3>
      <p>When you access and use our Services, we automatically collect:</p>
      <ul>
        <li>IP address and approximate geographic location</li>
        <li>Browser type, version, and language preference</li>
        <li>Device type, operating system, and screen resolution</li>
        <li>Pages visited, features used, and time spent on the platform</li>
        <li>Referring website or source</li>
        <li>Cookies and similar tracking technologies</li>
      </ul>

      <h3>1.3 Transaction Data</h3>
      <p>We collect information about purchases made through seller stores, including order details, delivery addresses, payment status, and fulfilment records.</p>

      <h2>2. How We Use Your Information</h2>
      <p>We use your personal information for the following purposes:</p>
      <ul>
        <li><strong>Service Delivery:</strong> To provide, operate, and maintain our platform, including store hosting, design tools, order processing, and fulfilment.</li>
        <li><strong>Account Management:</strong> To create and manage your account, authenticate your identity, and process seller payouts.</li>
        <li><strong>Communication:</strong> To send you transactional emails (order confirmations, shipping updates, payout notifications), service updates, and important account notices.</li>
        <li><strong>Analytics & Improvement:</strong> To analyse usage patterns, improve our Services, develop new features, and optimise user experience.</li>
        <li><strong>Legal Compliance:</strong> To comply with applicable laws, regulations, and legal obligations including POPIA, FICA (Financial Intelligence Centre Act), and the Consumer Protection Act.</li>
        <li><strong>Security:</strong> To detect, prevent, and address fraud, abuse, security incidents, and technical issues.</li>
        <li><strong>Marketing:</strong> With your consent, to send promotional materials about new features, templates, or special offers. You may opt out at any time.</li>
      </ul>

      <h2>3. Legal Bases for Processing (POPIA)</h2>
      <p>Under POPIA, we process your personal information on the following lawful bases:</p>
      <ul>
        <li><strong>Consent:</strong> Where you have given us explicit consent (e.g., marketing communications).</li>
        <li><strong>Contract:</strong> Where processing is necessary to perform our agreement with you (e.g., providing platform services).</li>
        <li><strong>Legal Obligation:</strong> Where we are required to process data to comply with South African law.</li>
        <li><strong>Legitimate Interest:</strong> Where processing is necessary for our legitimate business interests, provided these do not override your rights.</li>
      </ul>

      <h2>4. Sharing of Information</h2>
      <p>We do not sell your personal information. We may share your information with:</p>
      <ul>
        <li><strong>Payment Processors:</strong> OZOW and other financial service providers to process payments securely.</li>
        <li><strong>Fulfilment Partners:</strong> Printing and courier services (e.g., The Courier Guy, Paxi, Aramex) to fulfil and deliver orders.</li>
        <li><strong>Infrastructure Providers:</strong> Cloudflare (hosting, CDN, security), cloud storage providers for design assets.</li>
        <li><strong>Legal Authorities:</strong> Where required by law, regulation, legal process, or governmental request.</li>
        <li><strong>Business Transfers:</strong> In the event of a merger, acquisition, or sale of assets, your information may be transferred as part of that transaction.</li>
      </ul>

      <h2>5. Data Storage and Security</h2>
      <p>
        Your data is stored securely using industry-standard encryption protocols. Passwords are cryptographically hashed using bcrypt with salting. All data transmissions are protected using TLS 1.2 or higher. We implement access controls, audit logging, and regular security reviews to protect your information.
      </p>
      <p>
        While we take all reasonable steps to protect your personal information, no system is completely secure. By using our Services, you acknowledge that there are inherent risks in transmitting information over the internet.
      </p>

      <h2>6. Data Retention</h2>
      <p>We retain your personal information for as long as your account is active or as needed to provide Services. After account deletion, we retain certain data for up to 5 years to comply with South African financial and tax regulations (e.g., Income Tax Act, VAT Act). Anonymised analytics data may be retained indefinitely.</p>

      <h2>7. Your Rights Under POPIA</h2>
      <p>As a data subject under POPIA, you have the right to:</p>
      <ul>
        <li><strong>Access:</strong> Request confirmation of whether we hold your personal information and to access such information.</li>
        <li><strong>Correction:</strong> Request correction or updating of inaccurate or incomplete personal information.</li>
        <li><strong>Deletion:</strong> Request deletion of your personal information where it is no longer necessary for the purpose for which it was collected.</li>
        <li><strong>Object:</strong> Object to the processing of your personal information for direct marketing purposes.</li>
        <li><strong>Restriction:</strong> Request restriction of processing in certain circumstances.</li>
        <li><strong>Data Portability:</strong> Request a copy of your personal information in a structured, commonly used, machine-readable format.</li>
        <li><strong>Withdraw Consent:</strong> Withdraw consent at any time where we rely on consent as the lawful basis for processing.</li>
        <li><strong>Complaint:</strong> Lodge a complaint with the Information Regulator of South Africa.</li>
      </ul>
      <p>To exercise any of these rights, please contact us at <strong>privacy@zomieks.co.za</strong>.</p>

      <h2>8. Cookies</h2>
      <p>
        We use essential cookies required for platform functionality (authentication, session management). We may also use analytics cookies to understand usage patterns. You can manage cookie preferences through your browser settings. Disabling essential cookies may affect platform functionality.
      </p>

      <h2>9. Children's Privacy</h2>
      <p>
        Our Services are not directed to persons under the age of 18. We do not knowingly collect personal information from children under 18. If you are a parent or guardian and believe your child has provided us with personal information, please contact us and we will promptly delete such information.
      </p>

      <h2>10. Cross-Border Data Transfers</h2>
      <p>
        Some of our service providers may process data outside of South Africa (e.g., Cloudflare's global network). Where this occurs, we ensure that adequate safeguards are in place in accordance with POPIA Section 72, including contractual obligations that provide equivalent protection.
      </p>

      <h2>11. Changes to This Policy</h2>
      <p>
        We may update this Privacy Policy from time to time. Material changes will be communicated via email or a prominent notice on our platform. Continued use of our Services after changes constitutes acceptance of the updated policy.
      </p>

      <h2>12. Information Regulator Contact</h2>
      <p>If you are unsatisfied with how we handle your personal information, you may contact the Information Regulator of South Africa:</p>
      <ul>
        <li><strong>Website:</strong> https://inforegulator.org.za</li>
        <li><strong>Email:</strong> complaints.bi@inforegulator.org.za</li>
      </ul>

      <h2>13. Contact Us</h2>
      <p>
        For privacy-related enquiries or to exercise your rights, please contact our Information Officer:<br />
        <strong>Email:</strong> privacy@zomieks.co.za<br />
        <strong>Subject Line:</strong> POPIA Request — [Your Name]
      </p>
    </>
  );
}

function getTermsContent(): JSX.Element {
  return (
    <>
      <p><strong>Effective Date:</strong> {LAST_UPDATED}</p>
      <p>
        These Terms and Conditions ("Terms") govern your access to and use of the Zomieks platform, website, and services operated by Zomieks (Pty) Ltd ("Zomieks", "we", "our", or "us"), a company registered in the Republic of South Africa. By creating an account or using our Services, you agree to be bound by these Terms. If you do not agree, do not use our Services.
      </p>

      <h2>1. Definitions</h2>
      <ul>
        <li><strong>"Platform"</strong> means the Zomieks website, web application, APIs, design tools, website builder, and all related services.</li>
        <li><strong>"Seller"</strong> means a registered user who creates a store and lists products for sale on the Platform.</li>
        <li><strong>"Buyer"</strong> means any person who purchases products through a Seller's store on the Platform.</li>
        <li><strong>"Products"</strong> means custom-designed print-on-demand merchandise (including but not limited to t-shirts, hoodies, and apparel) offered through the Platform.</li>
        <li><strong>"Content"</strong> means all text, images, designs, graphics, logos, and other materials uploaded, created, or displayed by users on the Platform.</li>
        <li><strong>"Services"</strong> means all services offered by Zomieks including store hosting, design tools, order fulfilment, payment processing, and analytics.</li>
      </ul>

      <h2>2. Eligibility</h2>
      <p>To use our Services, you must:</p>
      <ul>
        <li>Be at least 18 years of age or the age of legal majority in your jurisdiction.</li>
        <li>Be a legal resident of, or have a registered business in, the Republic of South Africa.</li>
        <li>Have the legal capacity to enter into a binding agreement.</li>
        <li>Provide accurate and complete registration information.</li>
      </ul>

      <h2>3. Account Registration and Security</h2>
      <ul>
        <li>You must provide a valid email address, your full legal name, and choose a unique store URL slug upon registration.</li>
        <li>You are responsible for maintaining the confidentiality of your account credentials.</li>
        <li>You must immediately notify us of any unauthorised access to your account.</li>
        <li>Zomieks is not liable for losses arising from unauthorised use of your account where you have failed to safeguard your credentials.</li>
        <li>One person or entity may not operate multiple accounts without prior written approval from Zomieks.</li>
      </ul>

      <h2>4. Seller Responsibilities</h2>
      <h3>4.1 Content and Intellectual Property</h3>
      <ul>
        <li>You retain ownership of all original designs and content you upload to the Platform.</li>
        <li>By uploading content, you grant Zomieks a non-exclusive, worldwide, royalty-free licence to display, reproduce, and distribute your content solely for the purpose of operating the Platform and fulfilling orders.</li>
        <li>You represent and warrant that all content you upload does not infringe upon the intellectual property rights, trademarks, or copyrights of any third party.</li>
        <li>You shall not upload content that is defamatory, obscene, hateful, incites violence, promotes discrimination, or violates any applicable law.</li>
      </ul>

      <h3>4.2 Pricing and Revenue</h3>
      <ul>
        <li>Sellers set their own product markup prices above the base cost set by Zomieks.</li>
        <li>Sellers retain 85% of the profit margin (the difference between the sale price and the base cost).</li>
        <li>All prices on the Platform are displayed and transacted in South African Rand (ZAR).</li>
        <li>Zomieks reserves the right to modify base costs with 30 days' written notice to Sellers.</li>
      </ul>

      <h3>4.3 Payouts</h3>
      <ul>
        <li>Seller earnings are accumulated in a virtual wallet within the Platform.</li>
        <li>Payouts may be requested once the balance exceeds R100.00.</li>
        <li>Payouts are processed via EFT to a verified South African bank account.</li>
        <li>Payout processing may take up to 7 business days.</li>
        <li>KYC verification may be required before the first payout, in compliance with the Financial Intelligence Centre Act (FICA).</li>
      </ul>

      <h2>5. Orders and Fulfilment</h2>
      <ul>
        <li>Zomieks handles the printing, quality control, packaging, and shipping of all orders on behalf of Sellers.</li>
        <li>Standard fulfilment time is 3–7 business days from order confirmation, excluding shipping transit time.</li>
        <li>Shipping times vary depending on the delivery address and courier service, typically 2–5 additional business days within South Africa.</li>
        <li>Zomieks uses reputable courier partners including The Courier Guy, Paxi, and Aramex.</li>
        <li>Tracking information is provided to both the Buyer and Seller upon dispatch.</li>
      </ul>

      <h2>6. Buyer Terms</h2>
      <ul>
        <li>By placing an order, Buyers agree to provide accurate delivery information.</li>
        <li>Buyers acknowledge that products are custom-made (print-on-demand) and will be printed specifically for their order.</li>
        <li>Payment is processed at the time of order placement via OZOW or other approved payment methods.</li>
        <li>Buyers are responsible for ensuring the delivery address is correct. Zomieks is not liable for failed deliveries due to incorrect address information.</li>
      </ul>

      <h2>7. Prohibited Activities</h2>
      <p>You may not use the Platform to:</p>
      <ul>
        <li>Upload or sell counterfeit, pirated, or infringing products.</li>
        <li>Engage in fraud, money laundering, or any illegal activity.</li>
        <li>Distribute malware, viruses, or any harmful code.</li>
        <li>Attempt to gain unauthorised access to the Platform, other accounts, or our systems.</li>
        <li>Scrape, crawl, or use automated methods to extract data from the Platform without permission.</li>
        <li>Circumvent or manipulate Platform features, pricing, or security measures.</li>
        <li>Harass, bully, or threaten other users.</li>
        <li>Resell or redistribute Platform access or features.</li>
      </ul>

      <h2>8. Intellectual Property</h2>
      <p>
        The Platform, including its code, design, logos, trademarks, documentation, and all underlying technology, is the exclusive property of Zomieks (Pty) Ltd and is protected by South African intellectual property law including the Copyright Act 98 of 1978, the Trade Marks Act 194 of 1993, and applicable international treaties.
      </p>
      <p>You may not copy, modify, distribute, reverse-engineer, or create derivative works of any part of the Platform without our prior written consent.</p>

      <h2>9. Subscription Plans</h2>
      <ul>
        <li><strong>Free Plan:</strong> Includes 1 free product listing, website builder with all 10 templates, canvas design tool, basic analytics, and community support.</li>
        <li><strong>Pro Plan (R199/month):</strong> Includes unlimited product listings, priority fulfilment, advanced analytics, OZOW payments, priority email support, SEO controls, and audit logging.</li>
        <li>The Pro Plan is billed monthly. You may cancel at any time; cancellation takes effect at the end of the current billing period.</li>
        <li>No refunds are provided for partial billing periods on the Pro Plan.</li>
        <li>Zomieks reserves the right to modify subscription pricing with 30 days' notice.</li>
      </ul>

      <h2>10. Limitation of Liability</h2>
      <p>
        To the maximum extent permitted by South African law, including the Consumer Protection Act 68 of 2008:
      </p>
      <ul>
        <li>Zomieks provides the Platform on an "as is" and "as available" basis without warranties of any kind, whether express or implied.</li>
        <li>Zomieks shall not be liable for any indirect, incidental, special, consequential, or punitive damages, including loss of profits, revenue, data, or business opportunities.</li>
        <li>Our total liability for any claim arising from or related to the Services shall not exceed the amounts paid by you to Zomieks in the 12 months preceding the claim.</li>
        <li>Nothing in these Terms excludes liability that cannot be excluded under applicable law.</li>
      </ul>

      <h2>11. Indemnification</h2>
      <p>
        You agree to indemnify, defend, and hold harmless Zomieks, its directors, officers, employees, and agents from any claims, damages, losses, liabilities, and expenses (including legal fees) arising from your use of the Platform, your Content, your violation of these Terms, or your violation of any third-party rights.
      </p>

      <h2>12. Termination</h2>
      <ul>
        <li>You may terminate your account at any time by contacting support@zomieks.co.za.</li>
        <li>Zomieks may suspend or terminate your account immediately if you breach these Terms, engage in prohibited activities, or if required by law.</li>
        <li>Upon termination, your right to use the Platform ceases immediately. Pending payouts for completed orders will still be processed.</li>
        <li>Provisions that by their nature should survive termination will survive, including intellectual property, limitation of liability, indemnification, and dispute resolution clauses.</li>
      </ul>

      <h2>13. Dispute Resolution</h2>
      <ul>
        <li>These Terms are governed by the laws of the Republic of South Africa.</li>
        <li>Any dispute arising from these Terms shall first be attempted to be resolved through good-faith negotiation between the parties.</li>
        <li>If negotiation fails, the dispute shall be submitted to mediation under the rules of the Arbitration Foundation of Southern Africa (AFSA).</li>
        <li>If mediation fails, the dispute shall be resolved by arbitration under AFSA rules. The arbitration shall take place in Johannesburg, Gauteng.</li>
        <li>Nothing in this clause prevents either party from seeking urgent interim relief from a court of competent jurisdiction.</li>
      </ul>

      <h2>14. Force Majeure</h2>
      <p>
        Zomieks shall not be liable for any failure or delay in performing its obligations due to circumstances beyond its reasonable control, including but not limited to: natural disasters, pandemics, power outages, internet disruptions, government actions, civil unrest, or supply chain disruptions.
      </p>

      <h2>15. Modifications to Terms</h2>
      <p>
        Zomieks reserves the right to modify these Terms at any time. Material changes will be communicated via email and/or a prominent notice on the Platform at least 14 days before taking effect. Continued use of the Platform after changes become effective constitutes acceptance of the modified Terms.
      </p>

      <h2>16. Severability</h2>
      <p>
        If any provision of these Terms is found to be invalid, illegal, or unenforceable by a court of competent jurisdiction, the remaining provisions shall continue in full force and effect.
      </p>

      <h2>17. Entire Agreement</h2>
      <p>
        These Terms, together with our Privacy Policy and Refund Policy, constitute the entire agreement between you and Zomieks regarding your use of the Services and supersede all prior agreements, understandings, and communications.
      </p>

      <h2>18. Contact</h2>
      <p>
        For questions or concerns regarding these Terms, please contact us at:<br />
        <strong>Email:</strong> legal@zomieks.co.za<br />
        <strong>Subject Line:</strong> Terms Enquiry — [Your Name]
      </p>
    </>
  );
}

function getRefundContent(): JSX.Element {
  return (
    <>
      <p><strong>Effective Date:</strong> {LAST_UPDATED}</p>
      <p>
        This Refund Policy outlines the terms and conditions under which Zomieks (Pty) Ltd ("Zomieks", "we", "our", or "us") provides refunds, returns, and exchanges for products purchased through seller stores on our platform. This policy is drafted in compliance with the Consumer Protection Act 68 of 2008 ("CPA") and the Electronic Communications and Transactions Act 25 of 2002 ("ECT Act") of the Republic of South Africa.
      </p>

      <h2>1. Nature of Products</h2>
      <p>
        All products sold through the Zomieks platform are <strong>custom-made, print-on-demand items</strong>. Each product is individually printed and produced only after an order is placed, based on the specific design chosen by or created by the Seller. As such, products are considered bespoke/custom goods and are generally not eligible for return or exchange due to change of mind.
      </p>

      <h2>2. Cooling-Off Period (ECT Act Section 44)</h2>
      <p>
        Under the Electronic Communications and Transactions Act, consumers who purchase goods online are entitled to a 7-day cooling-off period from the date of delivery, during which they may return goods for a full refund without reason.
      </p>
      <p>
        <strong>However</strong>, Section 44(3)(b) of the ECT Act provides an exception for goods that have been made to the consumer's specifications or are clearly personalised. As all Zomieks products are custom-printed to order, this cooling-off cancellation right <strong>does not apply</strong> to purchases made on the Platform.
      </p>

      <h2>3. Eligible Refund Circumstances</h2>
      <p>Despite the custom nature of our products, we will provide a full refund or replacement in the following circumstances:</p>

      <h3>3.1 Defective or Damaged Products</h3>
      <ul>
        <li>The product arrived with a printing defect (e.g., misaligned print, colour fading, incomplete print, wrong design).</li>
        <li>The product arrived physically damaged (e.g., torn, stained during the printing or shipping process).</li>
        <li>The garment itself is defective (e.g., stitching failure, holes, wrong material).</li>
      </ul>

      <h3>3.2 Wrong Product</h3>
      <ul>
        <li>The wrong size was sent (different from what the Buyer ordered).</li>
        <li>The wrong product type was sent (e.g., ordered a hoodie, received a t-shirt).</li>
        <li>The wrong design or colour was printed.</li>
      </ul>

      <h3>3.3 Non-Delivery</h3>
      <ul>
        <li>The order was not delivered within 21 business days from the dispatch date.</li>
        <li>The order is confirmed lost by the courier and cannot be located through tracking.</li>
      </ul>

      <h2>4. How to Request a Refund</h2>
      <p>To request a refund, follow these steps:</p>
      <ol>
        <li><strong>Contact Us:</strong> Email <strong>support@zomieks.co.za</strong> within <strong>14 days</strong> of receiving the product (or within 14 days of the expected delivery date for non-delivery claims).</li>
        <li><strong>Provide Evidence:</strong> Include your order number, a detailed description of the issue, and clear photographs showing the defect, damage, or wrong product received.</li>
        <li><strong>Assessment:</strong> Our team will review your claim within <strong>3 business days</strong> and respond with a resolution.</li>
        <li><strong>Resolution:</strong> If approved, you will receive either:
          <ul>
            <li>A full replacement product shipped at no additional cost, or</li>
            <li>A full refund to the original payment method within <strong>10 business days</strong>.</li>
          </ul>
        </li>
      </ol>

      <h2>5. Non-Eligible Refund Situations</h2>
      <p>Refunds will <strong>not</strong> be provided in the following cases:</p>
      <ul>
        <li><strong>Change of Mind:</strong> You simply no longer want the product or changed your preference after ordering.</li>
        <li><strong>Incorrect Sizing (Buyer Error):</strong> If the Buyer selected the wrong size. We recommend checking the size guide before ordering.</li>
        <li><strong>Incorrect Delivery Address:</strong> If the order was shipped to the address provided by the Buyer and the Buyer made an error in the address.</li>
        <li><strong>Normal Wear and Tear:</strong> Fading, shrinkage, or damage resulting from washing, ironing, or general use after receipt.</li>
        <li><strong>Design Accuracy:</strong> The printed product matches the design as previewed in the checkout process (minor colour variations between screen displays and physical prints are inherent to printing processes and do not constitute a defect).</li>
        <li><strong>Late Claims:</strong> Claims submitted more than 14 days after delivery (or expected delivery date).</li>
      </ul>

      <h2>6. Returns Process</h2>
      <p>
        If a return is required (e.g., returning a defective item), Zomieks will provide a prepaid return shipping label or arrange a collection at no cost to the Buyer. Products must be returned in the condition in which they were received.
      </p>
      <p>
        <strong>Do not</strong> return products without first contacting us and receiving a return authorisation. Unauthorised returns will not be processed.
      </p>

      <h2>7. Seller Payouts and Refunds</h2>
      <p>
        When a refund is issued for a Buyer's order, the corresponding profit share for that order will be deducted from the Seller's earnings balance. If the Seller's balance is insufficient, the amount will be offset against future earnings. Sellers will be notified via email of any refund-related deductions.
      </p>

      <h2>8. Subscription Refunds (Pro Plan)</h2>
      <ul>
        <li>Pro Plan subscriptions may be cancelled at any time. Cancellation takes effect at the end of the current billing cycle.</li>
        <li>No pro-rata refunds are issued for the remaining days of a billing cycle after cancellation.</li>
        <li>If Zomieks encounters a billing error that results in an overcharge, the excess amount will be refunded within 10 business days.</li>
        <li>New Pro subscribers who cancel within 48 hours of their first subscription payment may request a full refund of that payment.</li>
      </ul>

      <h2>9. Chargebacks & Payment Disputes</h2>
      <p>
        We encourage Buyers to contact us directly before initiating a chargeback or payment dispute with their bank or payment provider. Filing a chargeback without first contacting Zomieks support may result in delays and may affect the Seller's account standing. We commit to resolving disputes fairly and promptly.
      </p>

      <h2>10. Consumer Protection Act Compliance</h2>
      <p>
        This Refund Policy is subject to the rights conferred by the Consumer Protection Act 68 of 2008 (CPA). Nothing in this policy is intended to limit or exclude any rights you may have under the CPA, including:
      </p>
      <ul>
        <li>The right to receive goods that are of good quality, in good working order, and free from defects (Section 55).</li>
        <li>The right to return defective goods within 6 months of delivery for repair, replacement, or refund (Section 56).</li>
        <li>The right to safe, good-quality goods (Section 55).</li>
      </ul>
      <p>
        Where this policy conflicts with any mandatory provision of the CPA, the CPA shall take precedence.
      </p>

      <h2>11. Changes to This Policy</h2>
      <p>
        Zomieks reserves the right to modify this Refund Policy at any time. Material changes will be communicated via email and/or a prominent notice on the Platform at least 14 days before taking effect. The policy applicable at the time of your purchase shall govern any refund claim for that order.
      </p>

      <h2>12. Contact Us</h2>
      <p>
        For refund requests, order issues, or questions about this policy, please contact us at:<br />
        <strong>Email:</strong> support@zomieks.co.za<br />
        <strong>Subject Line:</strong> Refund Request — Order #[Your Order Number]<br />
        <strong>Response Time:</strong> Within 3 business days
      </p>
    </>
  );
}

/* ================================================================== */
/*  POLICY PAGE COMPONENT                                              */
/* ================================================================== */
export function PolicyPage() {
  const { type } = useParams<{ type: string }>();
  const policyType = (type || "privacy") as PolicyType;
  const title = TITLES[policyType] || "Policy";

  useEffect(() => {
    document.title = `${title} | Zomieks`;
    window.scrollTo(0, 0);
  }, [title]);

  const content = useMemo(() => {
    switch (policyType) {
      case "privacy": return getPrivacyContent();
      case "terms": return getTermsContent();
      case "refund": return getRefundContent();
      default: return getPrivacyContent();
    }
  }, [policyType]);

  const tabStyle = (active: boolean): React.CSSProperties => ({
    padding: "0.6rem 1.25rem",
    borderRadius: 10,
    fontSize: "0.9rem",
    fontWeight: 600,
    textDecoration: "none",
    transition: "all 0.2s",
    color: active ? "#fff" : "#64748b",
    background: active ? "linear-gradient(135deg,#7c3aed,#a855f7)" : "transparent",
    border: active ? "none" : "1px solid rgba(0,0,0,0.08)",
    boxShadow: active ? "0 4px 14px rgba(124,58,237,0.25)" : "none",
  });

  return (
    <div style={{
      minHeight: "100vh",
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      background: "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(124,58,237,0.08) 0%, transparent 60%), #f8fafc",
    }}>
      {/* Header */}
      <div style={{
        background: "rgba(255,255,255,0.85)",
        backdropFilter: "blur(20px) saturate(180%)",
        borderBottom: "1px solid rgba(0,0,0,0.06)",
        position: "sticky",
        top: 0,
        zIndex: 50,
      }}>
        <div style={{ maxWidth: 900, margin: "0 auto", padding: "0.85rem 2rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Link to="/" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <div style={{ width: 30, height: 30, borderRadius: 8, background: "linear-gradient(135deg,#7c3aed,#c084fc)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 900, fontSize: 14 }}>Z</div>
            <span style={{ fontSize: "1.1rem", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.02em" }}>Zomieks</span>
          </Link>
          <Link to="/" style={{ color: "#7c3aed", textDecoration: "none", fontWeight: 600, fontSize: "0.9rem", display: "flex", alignItems: "center", gap: "0.35rem" }}>
            <span>←</span> Back to Home
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ maxWidth: 900, margin: "0 auto", padding: "1.5rem 2rem 0" }}>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <Link to="/policies/terms" style={tabStyle(policyType === "terms")}>Terms & Conditions</Link>
          <Link to="/policies/privacy" style={tabStyle(policyType === "privacy")}>Privacy Policy</Link>
          <Link to="/policies/refund" style={tabStyle(policyType === "refund")}>Refund Policy</Link>
        </div>
      </div>

      {/* Content Card */}
      <motion.div
        key={policyType}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        style={{ maxWidth: 900, margin: "0 auto", padding: "1.5rem 2rem 4rem" }}
      >
        <div style={{
          background: "rgba(255,255,255,0.9)",
          backdropFilter: "blur(12px)",
          borderRadius: 24,
          border: "1px solid rgba(255,255,255,0.6)",
          boxShadow: "0 15px 50px rgba(0,0,0,0.05), 0 1px 3px rgba(0,0,0,0.03)",
          padding: "3rem 2.5rem",
        }}>
          <h1 style={{
            fontSize: "clamp(1.75rem, 3vw, 2.5rem)",
            fontWeight: 800,
            color: "#0f172a",
            letterSpacing: "-0.02em",
            marginBottom: "0.5rem",
            margin: "0 0 0.25rem 0",
          }}>{title}</h1>
          <p style={{ color: "#94a3b8", fontSize: "0.85rem", marginBottom: "2.5rem" }}>Last updated: {LAST_UPDATED}</p>

          <div style={{
            color: "#334155",
            lineHeight: 1.8,
            fontSize: "0.95rem",
          }}>
            <style>{`
              .policy-content h2 {
                font-size: 1.3rem;
                font-weight: 700;
                color: #0f172a;
                margin: 2.5rem 0 0.75rem;
                letter-spacing: -0.01em;
              }
              .policy-content h3 {
                font-size: 1.1rem;
                font-weight: 600;
                color: #1e293b;
                margin: 1.5rem 0 0.5rem;
              }
              .policy-content p {
                margin: 0 0 1rem;
              }
              .policy-content ul, .policy-content ol {
                margin: 0 0 1rem;
                padding-left: 1.5rem;
              }
              .policy-content li {
                margin-bottom: 0.5rem;
              }
              .policy-content strong {
                color: #0f172a;
              }
            `}</style>
            <div className="policy-content">
              {content}
            </div>
          </div>
        </div>

        {/* Bottom Navigation */}
        <div style={{ display: "flex", justifyContent: "center", gap: "1rem", marginTop: "2rem", flexWrap: "wrap" }}>
          <Link to="/policies/terms" style={{ color: policyType === "terms" ? "#7c3aed" : "#64748b", textDecoration: "none", fontWeight: 600, fontSize: "0.85rem" }}>Terms & Conditions</Link>
          <span style={{ color: "#e2e8f0" }}>|</span>
          <Link to="/policies/privacy" style={{ color: policyType === "privacy" ? "#7c3aed" : "#64748b", textDecoration: "none", fontWeight: 600, fontSize: "0.85rem" }}>Privacy Policy</Link>
          <span style={{ color: "#e2e8f0" }}>|</span>
          <Link to="/policies/refund" style={{ color: policyType === "refund" ? "#7c3aed" : "#64748b", textDecoration: "none", fontWeight: 600, fontSize: "0.85rem" }}>Refund Policy</Link>
        </div>
      </motion.div>
    </div>
  );
}
