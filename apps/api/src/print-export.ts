/**
 * Print Export Pipeline — Comprehensive print-ready file system.
 *
 * Features:
 * 1-2.  PNG export at 300 DPI and 600 DPI
 * 3.    TIFF export for professional partners
 * 4.    Crop marks, bleed, and registration marks
 * 5-6.  ZIP bundle (single + batch)
 * 7.    Print instructions PDF
 * 8.    HD mockup previews in bundle
 * 9.    Auto-generate on payment confirmation
 * 10.   Persist to R2 storage
 * 11.   Partner download endpoint
 * 12.   Regenerate capability
 * 13.   Pre-download validation
 * 14.   Color profile metadata
 * 15.   Design placement spec sheet
 * 16.   Print file status dashboard
 * 17.   Per-color print files
 * 18.   SVG vector export integration
 * 19.   Order timeline logging
 * 20.   Webhook delivery to partners
 *
 * Architecture: Workers manages jobs/state/storage. Browser does Canvas rendering.
 * Generated files are stored in R2 at: print-files/{orderId}/{filename}
 */

import type { D1Database } from "@cloudflare/workers-types";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type PrintFileType =
  | "front-300.png" | "back-300.png"
  | "front-600.png" | "back-600.png"
  | "front.tiff" | "back.tiff"
  | "front-crop.png" | "back-crop.png"
  | "mockup-front.png" | "mockup-back.png"
  | "instructions.pdf"
  | "spec-sheet.pdf"
  | "front.svg" | "back.svg"
  | "bundle.zip";

export type PrintJobStatus = "pending" | "processing" | "completed" | "failed" | "regenerating";

export interface PrintJob {
  id: string;
  orderId: string;
  status: PrintJobStatus;
  designJsonFront: string | null;
  designJsonBack: string | null;
  variantColor: string;
  variantSize: string;
  templateVersionId: string | null;
  safezones: Record<string, { x: number; y: number; width: number; height: number }>;
  files: Record<string, string>; // filename → r2Key
  validationResult: ValidationResult | null;
  createdAt: string;
  completedAt: string | null;
  error: string | null;
}

export interface ValidationResult {
  isValid: boolean;
  canDownload: boolean;
  errors: string[];
  warnings: string[];
  score: number;
}

export interface PrintFileManifest {
  orderId: string;
  orderRef: string;
  status: PrintJobStatus;
  files: Array<{
    filename: string;
    type: PrintFileType;
    r2Key: string;
    downloadUrl: string;
    size: number | null;
    generatedAt: string;
  }>;
  validation: ValidationResult | null;
  specSheet: DesignPlacementSpec | null;
}

export interface DesignPlacementSpec {
  garmentType: string;
  garmentColor: string;
  garmentSize: string;
  printAreaMm: { width: number; height: number };
  printAreaInches: { width: number; height: number };
  printAreaPixels: { width: number; height: number; dpi: number };
  placementFromTop: { mm: number; inches: number };
  placementFromCenter: { mm: number; inches: number };
  safezoneMarginMm: number;
  colorProfile: string;
  fileFormats: string[];
}

/* ------------------------------------------------------------------ */
/*  R2 Storage Helpers                                                 */
/* ------------------------------------------------------------------ */

export function printFileR2Key(orderId: string, filename: string): string {
  return `print-files/${orderId}/${filename}`;
}

export function printFileDownloadUrl(apiBase: string, orderId: string, filename: string): string {
  return `${apiBase}/print-files/${orderId}/${filename}`;
}

/* ------------------------------------------------------------------ */
/*  Print Job Management                                               */
/* ------------------------------------------------------------------ */

/**
 * Create a print job record when an order is paid.
 * The job stays "pending" until admin triggers client-side generation.
 */
export async function createPrintJob(
  orderId: string,
  db: D1Database,
): Promise<string | null> {
  try {
    // Get order + product data
    const order = await db
      .prepare(`
        SELECT o.id, o.order_ref, o.product_id, o.tshirt_color, o.tshirt_size,
               p.design_json, p.design_json_back, p.template_id,
               p.mockup_image_url_front, p.mockup_image_url_back
        FROM orders o
        JOIN products p ON p.id = o.product_id
        WHERE o.id = ?1
      `)
      .bind(orderId)
      .first<Record<string, unknown>>();

    if (!order) return null;

    // Get template version + safezone data
    let safezones: Record<string, { x: number; y: number; width: number; height: number }> = {};
    let templateVersionId: string | null = null;

    if (order.template_id) {
      const templateData = await db
        .prepare("SELECT current_version FROM product_templates WHERE id = ?1")
        .bind(String(order.template_id))
        .first<Record<string, unknown>>();

      if (templateData?.current_version) {
        const version = await db
          .prepare("SELECT id, snapshot_json FROM template_versions WHERE template_id = ?1 AND version = ?2")
          .bind(String(order.template_id), Number(templateData.current_version))
          .first<Record<string, unknown>>();

        if (version) {
          templateVersionId = String(version.id);
          try {
            const snap = JSON.parse(String(version.snapshot_json));
            for (const surface of (snap.surfaces || [])) {
              if (surface.safezone) safezones[surface.surface_key] = surface.safezone;
            }
          } catch { /* ignore */ }
        }
      }
    }

    // Default safezones if none from template
    if (!safezones.front) safezones.front = { x: 170, y: 110, width: 160, height: 226 };
    if (!safezones.back) safezones.back = { x: 170, y: 130, width: 160, height: 226 };

    const jobId = crypto.randomUUID();
    await db
      .prepare(
        `INSERT OR REPLACE INTO order_template_snapshots
         (id, order_id, template_version_id, variant_color, variant_size, surface_snapshot_json, geometry_snapshot_json, export_status, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'pending', datetime('now'))`
      )
      .bind(
        jobId,
        orderId,
        templateVersionId,
        String(order.tshirt_color || "#FFFFFF"),
        String(order.tshirt_size || "M"),
        JSON.stringify({
          design_json_front: order.design_json || null,
          design_json_back: order.design_json_back || null,
          mockup_front: order.mockup_image_url_front || null,
          mockup_back: order.mockup_image_url_back || null,
        }),
        JSON.stringify({ safezones }),
      )
      .run();

    return jobId;
  } catch (err) {
    console.error("[print-export] createPrintJob failed:", (err as Error).message);
    return null;
  }
}

/**
 * Get the print job status and file manifest for an order.
 */
export async function getPrintJobManifest(
  orderId: string,
  db: D1Database,
  apiBase: string,
): Promise<PrintFileManifest | null> {
  const order = await db
    .prepare("SELECT id, order_ref FROM orders WHERE id = ?1")
    .bind(orderId)
    .first<Record<string, unknown>>();
  if (!order) return null;

  const snapshot = await db
    .prepare("SELECT * FROM order_template_snapshots WHERE order_id = ?1")
    .bind(orderId)
    .first<Record<string, unknown>>();

  const files: PrintFileManifest["files"] = [];

  // Check which files exist in R2 references
  const fileTypes: PrintFileType[] = [
    "front-300.png", "back-300.png",
    "front-600.png", "back-600.png",
    "front.tiff", "back.tiff",
    "front-crop.png", "back-crop.png",
    "mockup-front.png", "mockup-back.png",
    "instructions.pdf", "spec-sheet.pdf",
    "front.svg", "back.svg",
    "bundle.zip",
  ];

  // Parse asset refs from snapshot
  let assetRefs: Record<string, string> = {};
  if (snapshot?.asset_refs_json) {
    try { assetRefs = JSON.parse(String(snapshot.asset_refs_json)); } catch { /* ignore */ }
  }

  for (const ft of fileTypes) {
    const r2Key = assetRefs[ft] || printFileR2Key(orderId, ft);
    // Check if key is in asset refs (meaning file was generated)
    if (assetRefs[ft]) {
      files.push({
        filename: ft,
        type: ft,
        r2Key,
        downloadUrl: printFileDownloadUrl(apiBase, orderId, ft),
        size: null,
        generatedAt: snapshot?.created_at ? String(snapshot.created_at) : new Date().toISOString(),
      });
    }
  }

  return {
    orderId,
    orderRef: String(order.order_ref),
    status: (snapshot?.export_status as PrintJobStatus) || "pending",
    files,
    validation: null,
    specSheet: null,
  };
}

/**
 * Update print job status and store file references.
 */
export async function updatePrintJobFiles(
  orderId: string,
  fileRefs: Record<string, string>, // filename → r2Key
  status: PrintJobStatus,
  db: D1Database,
): Promise<void> {
  // Merge with existing refs
  const existing = await db
    .prepare("SELECT asset_refs_json FROM order_template_snapshots WHERE order_id = ?1")
    .bind(orderId)
    .first<Record<string, unknown>>();

  let currentRefs: Record<string, string> = {};
  if (existing?.asset_refs_json) {
    try { currentRefs = JSON.parse(String(existing.asset_refs_json)); } catch { /* ignore */ }
  }

  const mergedRefs = { ...currentRefs, ...fileRefs };

  await db
    .prepare(
      `UPDATE order_template_snapshots
       SET asset_refs_json = ?1, export_status = ?2
       WHERE order_id = ?3`
    )
    .bind(JSON.stringify(mergedRefs), status, orderId)
    .run();
}

/**
 * Generate a design placement spec sheet.
 */
export function generatePlacementSpec(
  garmentType: string,
  garmentColor: string,
  garmentSize: string,
  safezone: { x: number; y: number; width: number; height: number },
  canvasW = 500,
  canvasH = 600,
): DesignPlacementSpec {
  // Convert canvas coordinates to physical dimensions
  // Reference: 500×600 canvas = A4 print area (210×297mm) at 300 DPI
  const pxToMm = 210 / safezone.width; // Scale factor based on print area width ≈ A4
  const mmToInch = 0.03937;

  const printAreaMm = {
    width: Math.round(safezone.width * pxToMm),
    height: Math.round(safezone.height * pxToMm),
  };

  return {
    garmentType,
    garmentColor,
    garmentSize,
    printAreaMm,
    printAreaInches: {
      width: Math.round(printAreaMm.width * mmToInch * 10) / 10,
      height: Math.round(printAreaMm.height * mmToInch * 10) / 10,
    },
    printAreaPixels: { width: 2480, height: 3508, dpi: 300 },
    placementFromTop: {
      mm: Math.round(safezone.y * pxToMm),
      inches: Math.round(safezone.y * pxToMm * mmToInch * 10) / 10,
    },
    placementFromCenter: {
      mm: Math.round((safezone.x + safezone.width / 2 - canvasW / 2) * pxToMm),
      inches: Math.round((safezone.x + safezone.width / 2 - canvasW / 2) * pxToMm * mmToInch * 10) / 10,
    },
    safezoneMarginMm: Math.round(10 * pxToMm), // ~10px inset
    colorProfile: "sRGB IEC61966-2.1",
    fileFormats: ["PNG 300 DPI", "PNG 600 DPI", "TIFF 300 DPI", "SVG"],
  };
}

/* ------------------------------------------------------------------ */
/*  Order Timeline Logging (Feature 19)                                */
/* ------------------------------------------------------------------ */

export type PrintEventType =
  | "print_job_created"
  | "print_files_generating"
  | "print_files_generated"
  | "print_files_downloaded"
  | "print_files_sent_to_partner"
  | "print_files_regenerated"
  | "print_validation_failed"
  | "print_validation_passed";

export async function logPrintEvent(
  orderId: string,
  eventType: PrintEventType,
  actorId: string | null,
  details: Record<string, unknown> | null,
  db: D1Database,
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO order_events (id, order_id, event_type, old_value, new_value, actor_id, created_at)
         VALUES (?1, ?2, ?3, '', ?4, ?5, datetime('now'))`
      )
      .bind(
        crypto.randomUUID(),
        orderId,
        eventType,
        details ? JSON.stringify(details) : "",
        actorId || "",
      )
      .run();
  } catch { /* non-critical */ }
}

/* ------------------------------------------------------------------ */
/*  Webhook Delivery to Partners (Feature 20)                          */
/* ------------------------------------------------------------------ */

export async function deliverPrintFilesToPartner(
  orderId: string,
  partnerWebhookUrl: string,
  manifest: PrintFileManifest,
  webhookSecret?: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (webhookSecret) {
      headers["X-Webhook-Secret"] = webhookSecret;
    }

    const res = await fetch(partnerWebhookUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        event: "print_files_ready",
        orderId: manifest.orderId,
        orderRef: manifest.orderRef,
        files: manifest.files,
        timestamp: new Date().toISOString(),
      }),
      // Partner endpoints are third-party: bound the wait so a slow or hung
      // receiver can't block the Worker indefinitely.
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      return { ok: false, error: `Partner webhook returned ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}
