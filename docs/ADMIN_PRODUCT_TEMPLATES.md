# 👕 Admin Product Templates — Tutorial & Guidelines

> **Role required:** Admin  
> **Path:** `/admin/templates`  
> **Sidebar:** Administration → 👕 Product Templates

---

## What Are Product Templates?

A **Product Template** is the base printable product (e.g. a Classic T-Shirt, Hoodie, Mug) that the
platform offers to sellers. Each template can have multiple **Views** (e.g. Front, Back, Left
Sleeve), each with:

- A **Mockup Image** — a clean flat-lay or ghost-mannequin photo of the blank product used to
  render the seller's design on top.
- A **Safezone** — a rectangular print area on the canvas (500 × 600 reference size) that defines
  exactly where a seller's design will be composited onto the mockup. The design tool draws this as
  a dashed purple rectangle so sellers know the printable boundary.

Sellers and buyers never configure templates themselves; only admins do.

---

## How It Works — Architecture Overview

```
Admin uploads mockup image  →  stored via /seller/assets (R2 or DB fallback)
Admin sets safezone rect     →  stored as JSON in product_views.safezone_json
                                e.g. { "x": 170, "y": 110, "width": 160, "height": 226 }

Design tool (CanvasEngine)   →  reads CHEST_SAFEZONE from packages/design-tool/src/templates/tshirt.ts
MockupPreview component      →  draws design image within the safezone rect at render time
```

The **canvas reference size** is always **500 × 600 px**. All safezone coordinates are relative to
this virtual canvas regardless of the screen resolution. The engine scales everything up for
high-DPI export (4× for print = 2000 × 2400 px at 300 DPI).

---

## Step-by-Step Tutorial

### 1 — Log in as Admin

Navigate to `/admin/login` and enter:
- **Email:** `admin@zomieks.co.za`
- **Passphrase:** *(set during platform setup — default dev value: `zomieks-admin-2026`)*

### 2 — Go to Product Templates

Click **👕 Product Templates** in the left sidebar under *Administration*.

### 3 — Create a New Template

Fill in the **Create New Product Template** form at the top of the page:

| Field | Description | Example |
|-------|-------------|---------|
| **Template Name** | Short, descriptive product name (2–120 chars) | `Classic T-Shirt` |
| **Description** (optional) | Material, cut, or fit notes (up to 500 chars) | `100% Cotton, unisex crew-neck tee` |

Click **Create Template**. The template card appears below immediately.

### 4 — Add a Product View

Inside the template card, click **➕ Add View**. The *Add Product View* modal opens:

#### 4a — Set View Name

Choose a name that identifies the angle:

| View Name | When to use |
|-----------|-------------|
| `front`   | Primary chest-print side (default) |
| `back`    | Back print view |
| `sleeve`  | Left or right sleeve detail |
| `label`   | Neck label or inside tag |

#### 4b — Upload a Mockup Image

Click **📁 Upload Image** and select a PNG or JPEG:

- **Recommended size:** 500 × 600 px (exactly matches the canvas reference)
- **Max file size:** 10 MB
- **Format:** PNG (transparent backgrounds supported) or JPEG
- The image is uploaded via the `/seller/assets` endpoint and stored in R2 (or the local database
  in development mode). A thumbnail preview appears immediately on success.

**Best practices for mockup images:**
- Use a ghost-mannequin or flat-lay shot on a neutral background
- Keep the garment centred and proportional to the 500 × 600 canvas
- Avoid busy backgrounds that make the safezone preview hard to read
- Use PNG with transparency for the garment outline if you want the background to show through in
  the design tool

#### 4c — Configure the Safezone

The safezone defines the **printable area** on this view. Coordinates are in canvas pixels relative
to the 500 × 600 reference frame.

| Field | Description | Default (chest) |
|-------|-------------|-----------------|
| **X** | Left edge of the print area | 170 |
| **Y** | Top edge of the print area | 110 |
| **Width** | Width of the print area | 160 |
| **Height** | Height of the print area | 226 |

A **Live Preview** canvas renders the uploaded mockup with the dashed purple safezone rectangle
overlaid. Adjust the numbers and the preview updates in real time.

**Tips for setting the safezone:**
- The default values match the standard t-shirt chest print area (A4 aspect ratio, 1:1.414)
- For a **back print**, use the same X/Width/Height but shift Y down by ~20 px
- For a **full-front** bleed, expand to `x=135, y=100, width=230, height=340`
- Never extend the safezone into the sleeve, collar, or seam areas
- The safezone is a *guide* — sellers can still place objects outside it, but the dashed rectangle
  shows the safe print boundary

#### 4d — Save the View

Click **Save View**. The view card appears in the template's view grid showing:
- A preview with the safezone overlay rendered on the mockup
- The safezone coordinates as a monospace badge

---

### 5 — Add More Views

Repeat step 4 for each view angle you want to support (e.g. Front + Back).

---

### 6 — Delete a View or Template

- To remove a single view, click **🗑 Remove** on the view card.
- To remove an entire template (and all its views), click **🗑 Delete** on the template card.
  A confirmation dialog will appear. **This is irreversible.**

---

## API Reference

All endpoints require an `Authorization: Bearer <admin-jwt>` header.

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/admin/templates` | List all templates with their views |
| `POST` | `/admin/templates` | Create a new template |
| `DELETE` | `/admin/templates/:id` | Delete a template and all views |
| `POST` | `/admin/templates/:id/views` | Add a view to a template |
| `DELETE` | `/admin/templates/:id/views/:viewId` | Remove a single view |

### POST `/admin/templates` — request body

```json
{
  "name": "Classic T-Shirt",
  "description": "100% Cotton, unisex crew-neck tee"
}
```

### POST `/admin/templates/:id/views` — request body

```json
{
  "view_name": "front",
  "mockup_url": "http://localhost:8787/assets/abc123",
  "safezone": {
    "x": 170,
    "y": 110,
    "width": 160,
    "height": 226
  }
}
```

### GET `/admin/templates` — example response

```json
{
  "templates": [
    {
      "id": "f646296a-d724-4a88-94d3-d84d58b636df",
      "name": "Classic T-Shirt",
      "description": "100% Cotton, unisex crew-neck tee",
      "created_at": "2026-03-07T22:00:00Z",
      "views": [
        {
          "id": "9a1b2c3d-...",
          "template_id": "f646296a-...",
          "view_name": "front",
          "mockup_url": "http://localhost:8787/assets/abc123",
          "safezone_json": "{\"x\":170,\"y\":110,\"width\":160,\"height\":226}",
          "created_at": "2026-03-07T22:05:00Z"
        }
      ]
    }
  ]
}
```

---

## Database Schema

```sql
-- Product templates (one per garment type)
CREATE TABLE product_templates (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT,
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Views for each template (front, back, sleeve, etc.)
CREATE TABLE product_views (
  id            TEXT PRIMARY KEY,
  template_id   TEXT NOT NULL REFERENCES product_templates(id) ON DELETE CASCADE,
  view_name     TEXT NOT NULL,        -- e.g. "front"
  mockup_url    TEXT NOT NULL,        -- URL to the blank product image
  safezone_json TEXT,                 -- JSON: { x, y, width, height } on 500×600 canvas
  created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## Safezone in the Design Tool

The design tool (`packages/design-tool`) renders the safezone as a **dashed purple rectangle** on
the canvas scaffold layer. The default safezone is defined in:

```
packages/design-tool/src/templates/tshirt.ts
```

```typescript
export const CHEST_SAFEZONE: Rect = {
  x: 170,
  y: 110,
  width: 160,
  height: 226,
};
```

The `CanvasEngine` uses this rectangle for:

1. **Snap guides** — objects snap to the safezone edges and centre lines
2. **Alignment tools** — "Align Left/Centre/Right/Top/Centre/Bottom" aligns within the safezone
3. **Print export** — `exportPrintArea()` crops to the safezone at 300 DPI (4× scale)
4. **Mockup renders** — `MockupPreview` composites the design image within this rect

The `MockupPreview` component reads the safezone to position and scale the design on top of the
t-shirt render. When a product view is selected, its `safezone_json` from the database should
eventually override this default.

---

## Best Practices

### Mockup Image Quality
- **Resolution:** Match the 500 × 600 canvas exactly for pixel-perfect alignment
- **Lighting:** Use consistent, neutral lighting across all product mockups
- **Shadows:** Subtle drop shadows add realism but avoid heavy filters that obscure the print area
- **Colour variants:** Create one master mockup in white (neutral); the design tool tints it with
  `tshirtColor` at render time

### Safezone Sizing
- **Chest print:** `x=170, y=110, w=160, h=226` (default) — A4 aspect ratio
- **Full front:** `x=135, y=100, w=230, h=340` — oversized print
- **Back print:** `x=170, y=130, w=160, h=226` — built-in back mockup safezone, same width and slightly lower
- **Always** leave at least **30 px** buffer from the garment edges to avoid seam wrap
- **Never** cross the armhole line (~y=150 on standard t-shirts)

### Template Naming
- Use clear, seller-facing names: `"Classic T-Shirt"`, `"Premium Hoodie"`, `"Tote Bag"`
- Include the cut/style in the description: `"Slim fit, 180 gsm, preshrunk cotton"`
- Avoid internal codes or abbreviations in the name field

### View Naming Convention
| Name | Meaning |
|------|---------|
| `front` | Primary print side (shown by default in design tool) |
| `back` | Secondary side |
| `sleeve-left` | Left sleeve print |
| `sleeve-right` | Right sleeve print |
| `label` | Neck or woven label |
| `detail` | Close-up of special features |

---

## Troubleshooting

| Problem | Likely cause | Fix |
|---------|-------------|-----|
| "Forbidden for current role" on page load | Token expired or wrong user role | Log out and log back in as admin |
| "An internal error occurred" on upload | `data_base64` column missing in dev DB | Run: `wrangler d1 execute zomieks-pod --local --command "ALTER TABLE seller_assets ADD COLUMN data_base64 TEXT"` |
| Mockup preview is blank | Image URL not accessible from the browser | Check that the API server is running and the asset endpoint returns the image |
| Safezone canvas preview shows grey box | Image failed to load (CORS or path issue) | Ensure `mockup_url` is a fully qualified URL accessible from the browser |
| Template not appearing after create | Network error | Check the browser console and API server logs |

---

*Last updated: March 2026 — ZomieksPOD Admin Guide*
