# ZomieksPOD — User Tutorial

A complete guide to using the Zomieks print-on-demand platform as a **Seller**, **Buyer**, **Admin**, or **Printing Partner**.

---

## Table of Contents

1. [Getting Started as a Seller](#1-getting-started-as-a-seller)
2. [Seller Dashboard](#2-seller-dashboard)
3. [Designing Products](#3-designing-products)
4. [Managing Products](#4-managing-products)
5. [Building Your Online Store](#5-building-your-online-store)
6. [Analytics & Insights](#6-analytics--insights)
7. [Finances & Withdrawals](#7-finances--withdrawals)
8. [KYC Verification](#8-kyc-verification)
9. [Subscription Plans](#9-subscription-plans)
10. [Settings & Profile](#10-settings--profile)
11. [Buying Products (Customer)](#11-buying-products-customer)
12. [Order Tracking](#12-order-tracking)
13. [Admin Panel](#13-admin-panel)
14. [Partner Portal](#14-partner-portal)
15. [Keyboard Shortcuts](#15-keyboard-shortcuts)
16. [FAQ](#16-faq)

---

## 1. Getting Started as a Seller

### Creating Your Account

1. Navigate to `/register`
2. Fill in:
   - **Full Name** — your display name
   - **Email** — used for login and order notifications
   - **Password** — minimum 8 characters (strength meter guides you)
   - **Store Slug** — your unique store URL (e.g., `my-brand` gives you `/store/my-brand`)
3. Complete the Cloudflare Turnstile verification (bot protection)
4. Click **Create Account**

Your seller account is created immediately with the **Free plan** (5 product limit).

### Logging In

1. Go to `/login`
2. Enter your email and password
3. Click **Sign In**
4. You'll be redirected to your seller dashboard

### Forgot Password

1. Go to `/forgot-password`
2. Enter your email address
3. Check your inbox for a reset link (valid for 1 hour)
4. Click the link and set a new password at `/reset-password`

---

## 2. Seller Dashboard

After logging in, you'll see your **Dashboard Overview** at `/dashboard`.

### Overview Page

The overview shows at-a-glance metrics:
- **Total Products** — how many products you've created
- **Total Orders** — orders received
- **Revenue** — your total earnings
- **Subscription Status** — Free or Pro plan

Quick action buttons let you:
- Create a new design
- View all products
- Check finances
- Manage your store

### Sidebar Navigation

| Menu Item      | Path                     | Description                    |
|----------------|--------------------------|--------------------------------|
| Overview       | `/dashboard`             | Dashboard home                 |
| Products       | `/dashboard/products`    | Manage your products           |
| Design Tool    | `/dashboard/products/design` | Create new designs         |
| My Website     | `/dashboard/storefront`  | Build your online store        |
| Analytics      | `/dashboard/analytics`   | Sales analytics & insights     |
| Finances       | `/dashboard/finances`    | Balance, transactions, payouts |
| Settings       | `/dashboard/settings`    | Profile & subscription         |
| KYC            | `/dashboard/kyc`         | Identity verification          |

---

## 3. Designing Products

### Opening the Design Tool

1. Navigate to **Products > Design Tool** or click "Create Design" from the overview
2. The canvas design editor loads (may take a moment on first load)

### Using the Design Tool

The design tool is a full-featured canvas editor:

- **Add Text** — Click the text tool, type your text, customize font, size, color, and position
- **Upload Images** — Upload PNG/JPG images to place on your design
- **Layers** — Arrange elements front-to-back
- **Colors** — Choose t-shirt colors from available options
- **Views** — Design front and back of the shirt (if template supports it)

### Product Templates

If admin has configured product templates:
1. A template picker appears when you open the design tool
2. Select a template (e.g., "Classic T-Shirt", "Premium Hoodie")
3. The template loads with its views, colors, and sizing

### Setting Your Price

Below the design tool:
1. **Base Price** — set by the platform (cost of production + shipping)
2. **Your Markup** — how much you add on top (this is your profit)
3. The **Selling Price** = Base Price + Your Markup
4. Platform takes 15% of your markup as a fee
5. **You keep 85%** of your markup

Example:
- Base price: R231
- Your markup: R60
- Selling price: R291
- Platform fee: R9 (15% of R60)
- **Your earning: R51 per sale**

### Auto-Save

Your design auto-saves to your browser every 30 seconds. If you accidentally close the page, you'll see a "Restore unsaved work?" prompt next time you open the designer.

### Publishing

1. Click **Save & Publish** (or **Save as Draft** to finish later)
2. Enter a product name and description
3. Choose status: Draft or Published
4. Published products appear in your store immediately

---

## 4. Managing Products

### Product List (`/dashboard/products`)

View all your products in a sortable grid:
- **Name** — product title
- **Status** — Draft or Published
- **Price** — selling price
- **Orders** — number of orders received
- **Created** — creation date

### Actions

- **Edit** — Opens the design tool with the product loaded
- **Duplicate** — Creates a copy for quick variations
- **Delete** — Permanently removes the product
- **Toggle Status** — Switch between Draft and Published

### Search & Filter

Use the search bar to find products by name. Filter by status (All, Published, Draft).

---

## 5. Building Your Online Store

### Website Builder (`/dashboard/storefront`)

The website builder lets you fully customize your public store at `/store/your-slug`.

### Theme Selection

Choose from 10+ themes:
- Free themes: Classic, Bold, Minimal, Neon, etc.
- Pro themes: Premium themes unlocked with Pro subscription or individual purchase

### Customization Options

**Hero Section:**
- Choose hero type: Banner, Video, Slideshow, Split, Minimal
- Set heading text and subtitle
- Choose CTA button text and link
- Animated text entrance effects
- Video background URL (for Video hero)

**Navigation:**
- 4 nav styles: Classic, Centered, Minimal, Hamburger
- Customize nav links
- Add announcement bar with custom text and colors

**Products Section:**
- Grid or list layout
- Sort options: Featured, New Arrivals, Price Low/High, Popular
- Show/hide reviews

**Footer:**
- Custom background and text colors
- Social media links (Instagram, TikTok, Facebook, Twitter, YouTube, LinkedIn)
- Newsletter signup toggle
- Custom footer columns with links
- Track order link toggle

### Live Preview

The builder shows a real-time preview of your store as you make changes. Toggle between desktop and mobile views.

### Saving Templates

Save your current configuration as a named template to quickly switch between different looks.

---

## 6. Analytics & Insights

### Analytics Page (`/dashboard/analytics`)

View your store's performance data:

**Summary Cards:**
- Total views
- Total orders
- Revenue
- Conversion rate

**Charts:**
- Daily views and orders over time (line chart)
- Revenue trend
- Top-selling products (bar chart)

**Pro Plan Enhanced Analytics:**
- Revenue by day (30-day trend)
- Order status breakdown
- Top 5 products by quantity sold
- Conversion funnel analysis

---

## 7. Finances & Withdrawals

### Finances Page (`/dashboard/finances`)

**Balance Overview:**
- **Available Balance** — funds ready to withdraw
- **Pending Balance** — funds from recent orders (released after delivery)

**Transaction History:**
- View all transactions: orders, withdrawals, subscription payments
- Filter by type and date
- Export transactions as CSV

### Requesting a Withdrawal

1. Navigate to **Finances**
2. Click **Request Withdrawal**
3. Enter the amount (minimum R100)
4. Confirm your bank details
5. Submit the request

Requirements:
- KYC verification must be approved
- Bank details must be on file
- Minimum withdrawal: R100

Withdrawals are processed by the admin and funds arrive in 1-3 business days.

### Bank Details

Update your bank details in the Finances page:
- Bank name
- Account holder name
- Account number
- Branch code
- Account type

---

## 8. KYC Verification

### Why KYC?

KYC (Know Your Customer) verification is required before you can withdraw funds. It helps prevent fraud and ensures compliance with South African regulations.

### KYC Process (`/dashboard/kyc`)

**Step 1: Basic Information**
- Full legal name
- South African ID number

**Step 2: Document Upload**
- Upload a clear photo of your SA ID document (front)
- Upload a selfie holding your ID document

**Step 3: Review**
- Admin reviews your submission within 1-3 business days
- You'll receive a notification when approved or if more info is needed

### KYC Statuses

| Status     | Meaning                                      |
|------------|----------------------------------------------|
| Not Started | You haven't submitted KYC yet               |
| Pending    | Submitted, awaiting admin review              |
| Approved   | Verified — you can withdraw funds             |
| Rejected   | Issues found — resubmit with correct documents |

---

## 9. Subscription Plans

### Free Plan

- Up to **5 products**
- Basic storefront
- "Powered by Zomieks" branding on your store
- Standard support

### Pro Plan

- Up to **200 products**
- All premium themes
- Remove "Powered by Zomieks" branding
- Enhanced analytics
- SEO tools
- Email order notifications
- Custom domain support
- Priority support

### Pricing

| Billing Cycle | Price       |
|---------------|-------------|
| Monthly       | R200/month  |
| Yearly        | R2,000/year (save R400) |

### Upgrading

1. Go to **Settings** (`/dashboard/settings`)
2. Click **Upgrade to Pro**
3. Choose monthly or yearly billing
4. Complete payment via Ozow
5. Pro features activate immediately

### Renewal

Pro subscriptions need manual renewal:
1. You'll receive email reminders 3 days and 1 day before expiry
2. Go to Settings and click **Renew**
3. Choose billing cycle and pay
4. If expired, your account downgrades to Free (your products above the limit become drafts)

---

## 10. Settings & Profile

### Profile Settings (`/dashboard/settings`)

Update your:
- Display name
- Email address
- Store slug (URL)
- Password

### Notification Preferences

The notification bell in the top nav shows real-time notifications:
- New orders
- KYC status updates
- Subscription reminders
- System announcements

Click a notification to mark it as read, or use "Mark all as read."

---

## 11. Buying Products (Customer)

### Browsing a Store

1. Visit a seller's store at `/store/store-slug`
2. Browse products in the grid
3. Use the search bar to find specific items
4. Click a product for details

### Product Detail Page

View:
- Product images (front and back)
- Price
- Available sizes (S, M, L, XL, 2XL, 3XL)
- Available colors
- Seller information

### Adding to Cart

1. Select your **size** and **color**
2. Click **Add to Cart**
3. The cart drawer opens showing your items
4. Adjust quantity or remove items as needed
5. Continue shopping or proceed to checkout

### Checkout (`/checkout`)

1. Review your cart items
2. Fill in your details:
   - Full name
   - Email address
   - Phone number
   - Shipping address (street, city, province, postal code)
3. Review the order summary:
   - Subtotal
   - Shipping (flat rate)
   - VAT (included)
   - Total
4. Click **Place Order**
5. Complete payment via Ozow (instant EFT)
6. Receive order confirmation email with tracking reference

### Payment

Zomieks uses **Ozow** for secure instant EFT payments:
- Supported banks: FNB, Standard Bank, Nedbank, Absa, Capitec, and more
- No credit card needed
- Instant confirmation

---

## 12. Order Tracking

### Track Your Order (`/track-order`)

1. Go to `/track-order`
2. Enter your order reference number (e.g., `ZOM-ABC123-XY4Z`)
3. Click **Track**

### Order Statuses

| Status          | Meaning                                    |
|-----------------|--------------------------------------------|
| Pending Payment | Order created, awaiting payment            |
| Paid            | Payment received, processing               |
| Processing      | Order being prepared                       |
| Printing        | Design being printed on the product        |
| Shipped         | Order dispatched with courier              |
| Delivered       | Order delivered to your address            |
| Cancelled       | Order was cancelled                        |
| Refunded        | Payment refunded                           |

### Timeline

The tracking page shows a timeline of all status changes with timestamps.

### Shipping

- Estimated delivery: **3-5 business days** within South Africa
- Tracking number and courier name shown when shipped
- Email notifications at each stage (printing, shipped, delivered)

---

## 13. Admin Panel

### Accessing Admin (`/admin/login`)

Admins log in separately at `/admin/login` with admin credentials.

### Admin Dashboard (`/admin`)

Overview metrics:
- Total sellers, products, orders
- Revenue and platform fees
- Recent activity

### Order Management (`/admin/orders`)

- View all platform orders with cursor-based pagination
- Filter and search orders
- Click an order to:
  - Update order status and fulfillment status
  - Add tracking number and courier
  - View order timeline
  - Add admin notes
  - Process refund
- Batch status updates for multiple orders

### Product Oversight (`/admin/products`)

- View all products across sellers
- Adjust base pricing and markup

### KYC Review (`/admin/kyc`)

- View pending KYC submissions
- Download ID documents and selfies
- Approve or reject with reason

### User Management (`/admin/users`)

- View all sellers
- See their products, orders, subscription status

### Platform Settings (`/admin/settings`)

Configure:
- Base price
- Shipping flat rate
- Platform fee percentage
- VAT rate
- Minimum withdrawal amount

### Email Settings (`/admin/settings/email`)

Configure SMTP for transactional emails:
- SMTP host, port, user, password
- Sender name and address

### Payment Settings (`/admin/settings/ozow`)

Configure Ozow integration:
- Site code
- Private key
- API key
- Test/Live mode toggle

### Policies (`/admin/policies`)

Edit platform policies (rich text):
- Terms of Service
- Privacy Policy
- Refund Policy
- Shipping Policy

### Product Templates (`/admin/templates`)

Manage the product catalog:
- Create templates (e.g., "Classic T-Shirt", "Hoodie")
- Set base price per template
- Add views (Front, Back, Sleeve) with mockup images and safezones
- Add color options
- Add size options
- Delete templates and views

### Theme Management (`/admin/themes`)

Manage the theme marketplace:
- View all themes (free and paid)
- Set pricing (free or paid with ZAR amount)
- Toggle theme availability
- View theme previews and features

### Printing Partners (`/admin/partners`)

Manage the printing partner network:
- Add new printing partners (name, email, company, phone)
- Set product pricing per partner
- Assign orders to partners
- Track partner fulfillment
- Manage partner payments

### Partner Analytics (`/admin/partner-analytics`)

View partner performance:
- Total partners, active/inactive
- Orders by status
- Total spend and payments
- Average fulfillment time
- Per-partner breakdown

---

## 14. Partner Portal

### Partner Login (`/partner/login`)

Printing partners log in at `/partner/login` with credentials created by admin.

### Contract Signing (`/partner/contract`)

New partners must sign the printing partner agreement before accessing the dashboard.

### Partner Dashboard (`/partner/dashboard`)

**Order Queue:**
- View assigned orders
- Accept or reject orders
- Update status: Accepted → Printing → Shipped → Completed
- Add tracking numbers

**Balance:**
- View total earned
- View total paid out
- Track pending payments

**Payment History:**
- View all payments with dates and references

---

## 15. Keyboard Shortcuts

Press **?** to open the keyboard shortcuts modal.

| Shortcut     | Action                  |
|--------------|-------------------------|
| `?`          | Show shortcuts modal    |
| `/`          | Focus search bar        |
| `G then H`   | Go to Overview (Home)  |
| `G then P`   | Go to Products         |
| `G then D`   | Go to Design Tool      |
| `G then A`   | Go to Analytics        |
| `G then F`   | Go to Finances         |
| `G then S`   | Go to Settings         |
| `Escape`     | Close modals/drawers   |

---

## 16. FAQ

**Q: How much does it cost to start selling?**
A: Free! The Free plan lets you create up to 5 products at no cost. You only earn less due to the "Powered by Zomieks" branding.

**Q: When do I get paid?**
A: Seller earnings move from "pending" to "available" when orders are marked as delivered. You can then withdraw any amount over R100 to your bank account.

**Q: Can I sell from outside South Africa?**
A: Currently Zomieks is focused on South African sellers and buyers. All pricing is in ZAR and shipping is within South Africa.

**Q: What products can I sell?**
A: T-shirts are the primary product. Additional product types (hoodies, mugs, phone cases) will be added as the product template catalog expands.

**Q: How does printing work?**
A: When a customer places an order, it goes to our printing partner network. Partners print your design on the product, package it, and ship directly to the customer. You never touch inventory.

**Q: What if a customer wants a refund?**
A: Refunds are handled by the platform admin. If approved, the refund amount is deducted from the seller's balance and returned to the buyer.

**Q: Can I use my own domain?**
A: Yes! Pro plan subscribers can set up a custom domain for their store in the settings page.

**Q: Is my data safe?**
A: Yes. Passwords are hashed with PBKDF2-SHA256, all API communication uses HTTPS, and we implement comprehensive security headers and rate limiting.
