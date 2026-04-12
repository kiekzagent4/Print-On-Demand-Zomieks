# AI Feature — Hidden (Reactivation Guide)

**Status**: Completely hidden from all frontend UI  
**Date hidden**: 2026-04-11  
**Reason**: AI image quality insufficient for print — parked until custom model is built  
**Backend**: API routes still exist but not called from frontend

---

## What Was Hidden

### Routes & Navigation
- `/dashboard/credits` — AI credits purchase page
- `/admin/ai-settings` — Admin AI configuration panel
- Admin sidebar "AI Generation" nav item
- Admin page meta entry for AI settings

### Design Tool
- Brain icon (🧠) "AI Design" tab in sidebar
- `AiGeneratePanel` component (model selector, prompt input, generation UI)
- Auto-enhance pipeline on image placement
- AI props on DesignToolV2 (aiApiBase, aiAuthToken, aiTokenRefresh)

### Plans & Pricing
- "10 free AI credits/month" from Free plan features
- "200 AI credits/month" from Pro plan features
- "AI-powered growth advisor" text replaced with "Growth advisor & smart tips"
- "HD AI models" text replaced with "HD exports"

### Admin Pages
- AI Credits column in AdminUsersPage (user table)
- AI Credits control in AdminSandboxPage
- AI Generation nav item in admin sidebar

### Exports
- `aiQuality.ts` functions no longer exported from `@zomieks/design-tool` package
- `AiGeneratePanel` component no longer imported in DesignSidebar

---

## Files NOT Deleted (preserved for reactivation)

| File | Purpose |
|------|---------|
| `packages/design-tool/src/controls/AiGeneratePanel.tsx` | Full AI generation UI |
| `packages/design-tool/src/engine/aiQuality.ts` | Upscaling, enhancement, scoring |
| `apps/api/src/ai-generation.ts` | API endpoints (generate, upscale, bg-remove) |
| `apps/web/src/pages/dashboard/CreditsPage.tsx` | Credits purchase page |
| `apps/web/src/pages/admin/AdminAiSettingsPage.tsx` | Admin AI config page |

---

## How to Reactivate

Search for `[AI FEATURE HIDDEN]` across the codebase:
```bash
grep -rn "AI FEATURE HIDDEN" apps/web/src/ packages/design-tool/src/
```

### Step 1: App.tsx
Uncomment lazy imports for `AdminAiSettingsPage` and `CreditsPage`, and their routes.

### Step 2: DashboardLayout.tsx
Uncomment `{ to: "/admin/ai-settings", ... }` nav item and page meta entry.

### Step 3: DesignSidebar.tsx
- Uncomment `import { enhanceForPrint }` and `import { AiGeneratePanel }`
- Uncomment `{ id: "ai", icon: "🧠", label: "AI Design" }` tab
- Uncomment the `AiGeneratePanel` rendering block

### Step 4: DesignPage.tsx
Uncomment `aiApiBase`, `aiAuthToken`, `aiTokenRefresh` props.

### Step 5: index.ts (design-tool)
Uncomment AI quality utility exports.

### Step 6: Plans & Pricing
- MyPlansPage.tsx: Restore "AI credits/month" text
- SettingsPage.tsx: Restore "HD AI models" and "AI credits/month"

### Step 7: Admin Pages
- AdminUsersPage.tsx: Uncomment AI Credits column header and data cells
- AdminSandboxPage.tsx: Uncomment AI Credits input control

### Verification
```bash
npm run typecheck
```
Visit `/dashboard/credits` and `/admin/ai-settings` to confirm pages load.
