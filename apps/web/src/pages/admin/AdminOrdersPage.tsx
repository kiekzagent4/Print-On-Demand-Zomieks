import { useCallback, useEffect, useState } from "react";
import { API_BASE as API, authFetch } from "../../lib/api";
// JSZip is lazy-loaded when needed (large library, only used for export)
const getJSZip = () => import("jszip").then((m) => m.default);

type PrintWarning = {
  type: "low_resolution" | "outside_safezone" | "low_contrast" | "small_text";
  message: string;
  severity: "warning" | "error";
};

type AdminOrder = {
  id: string;
  order_ref: string;
  buyer_email: string;
  buyer_name: string;
  product_id: string;
  product_name: string;
  design_image_url: string | null;
  design_image_url_back: string | null;
  mockup_image_url_front: string | null;
  mockup_image_url_back: string | null;
  quantity: number;
  subtotal: number;
  platform_fee: number;
  seller_amount: number;
  status: string;
  fulfillment_status: string;
  tshirt_color: string;
  tshirt_size: string;
  tracking_number: string | null;
  courier: string | null;
  shipping_address: string | null;
  created_at: string;
  seller_name: string;
  store_slug: string;
  print_downloaded_at: string | null;
  print_downloaded_by: string | null;
  design_json: string | null;
  design_json_back: string | null;
  front_safezone_json: string | null;
  back_safezone_json: string | null;
  warnings?: PrintWarning[];
  refund_request_id?: string | null;
  refund_request_status?: string | null;
  refund_request_reason?: string | null;
  refund_request_date?: string | null;
};

type OrderNote = {
  id: string;
  note: string;
  created_at: string;
  admin_name: string | null;
};

type OrderEvent = {
  id: string;
  event_type: string;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
  actor_name: string | null;
};

const STATUSES = ["pending_payment", "paid", "payment_failed", "completed", "shipped", "delivered", "cancelled", "refunded"];
const FULFILLMENT_STATUSES = ["awaiting_payment", "processing", "submitted", "printing", "shipped", "delivered", "cancelled"];

/** Infer product type from product name for partner pricing lookup */
function inferProductType(productName: string | null): string {
  const name = (productName || "").toLowerCase();
  if (name.includes("hoodie") || name.includes("sweatshirt")) return "hoodie";
  if (name.includes("cap") || name.includes("hat") || name.includes("beanie")) return "cap";
  if (name.includes("mug") || name.includes("cup")) return "mug";
  if (name.includes("poster") || name.includes("print") || name.includes("canvas")) return "poster";
  if (name.includes("tote") || name.includes("bag")) return "tote_bag";
  return "tshirt"; // default
}

export function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [activeTab, setActiveTab] = useState<"orders" | "print-queue" | "ai-purchases" | "refund-requests">("orders");

  // Batch selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [batchStatus, setBatchStatus] = useState("");
  const [batchFulfillment, setBatchFulfillment] = useState("");

  // Tracking inputs
  const [trackingOrderId, setTrackingOrderId] = useState<string | null>(null);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [courierName, setCourierName] = useState("");

  // Notes modal
  const [notesOrderId, setNotesOrderId] = useState<string | null>(null);
  const [notes, setNotes] = useState<OrderNote[]>([]);
  const [newNote, setNewNote] = useState("");
  const [notesLoading, setNotesLoading] = useState(false);

  // Timeline modal
  const [timelineOrderId, setTimelineOrderId] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<OrderEvent[]>([]);
  const [timelineLoading, setTimelineLoading] = useState(false);

  // Refund modal
  const [refundOrderId, setRefundOrderId] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState("");

  // Detail modal
  const [detailOrder, setDetailOrder] = useState<AdminOrder | null>(null);
  const [detailPaymentStatus, setDetailPaymentStatus] = useState("");
  const [detailFulfillmentStatus, setDetailFulfillmentStatus] = useState("");
  const [detailTrackingOpen, setDetailTrackingOpen] = useState(false);
  const [detailTrackingNumber, setDetailTrackingNumber] = useState("");
  const [detailCourier, setDetailCourier] = useState("");

  // Print improvements state
  const [previewOrder, setPreviewOrder] = useState<AdminOrder | null>(null);
  const [previewSide, setPreviewSide] = useState<"front" | "back">("front");
  const [exportDpi, setExportDpi] = useState(300);
  const [downloadFilter, setDownloadFilter] = useState<"all" | "downloaded" | "not-downloaded">("all");
  const [showBatchConfirm, setShowBatchConfirm] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState("");
  const [zipFilesDone, setZipFilesDone] = useState(0);
  const [zipFilesTotal, setZipFilesTotal] = useState(0);
  const [copiedDetails, setCopiedDetails] = useState(false);

  // Partner assignment
  const [partners, setPartners] = useState<{id: string; name: string; company_name: string | null; contractSigned?: boolean; priceZar?: number | null}[]>([]);
  const [assigningOrderId, setAssigningOrderId] = useState<string | null>(null);
  const [assignedPartners, setAssignedPartners] = useState<Record<string, string>>({});

  // AI credit purchases
  type AiPurchase = {
    id: string; sellerId: string; sellerName: string; sellerEmail: string;
    packName: string; credits: number; amountZar: number;
    paymentRef: string; status: string; purchasedAt: string; paidAt: string | null;
  };
  type AiPurchaseStats = {
    total: number; paidCount: number; totalRevenue: number;
    totalCreditsSold: number; pendingCount: number; failedCount: number;
  };
  const [aiPurchases, setAiPurchases] = useState<AiPurchase[]>([]);
  const [aiPurchaseStats, setAiPurchaseStats] = useState<AiPurchaseStats | null>(null);
  const [aiPurchasesLoading, setAiPurchasesLoading] = useState(false);
  const [aiPurchaseFilter, setAiPurchaseFilter] = useState("all");
  const [aiNextCursor, setAiNextCursor] = useState<string | null>(null);

  // Refund requests
  type RefundRequest = {
    id: string; order_ref: string; buyer_email: string; buyer_name: string;
    buyer_phone: string; reason: string; bank_name: string; account_holder: string;
    account_number: string; branch_code: string; image_urls: string; status: string;
    admin_notes: string | null; created_at: string; updated_at: string | null;
  };
  const [refundRequests, setRefundRequests] = useState<RefundRequest[]>([]);
  const [refundRequestsLoading, setRefundRequestsLoading] = useState(false);
  const [refundFilter, setRefundFilter] = useState("all");
  const [expandedRefundId, setExpandedRefundId] = useState<string | null>(null);
  const [rejectingRefundId, setRejectingRefundId] = useState<string | null>(null);
  const [rejectNotes, setRejectNotes] = useState("");
  const [processingRefundId, setProcessingRefundId] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    authFetch(`${API}/admin/orders`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setOrders(data.orders || []))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const loadPartners = useCallback((productType?: string) => {
    const pt = productType || "tshirt";
    authFetch(`${API}/admin/partners/active-with-prices?product_type=${pt}`)
      .then((r) => r.ok ? r.json() : Promise.reject())
      .then((data) => {
        setPartners((data.partners || []).map((p: {id: string; name: string; companyName: string | null; contractSigned?: boolean; priceZar?: number | null}) => ({
          id: p.id, name: p.name, company_name: p.companyName,
          contractSigned: p.contractSigned, priceZar: p.priceZar,
        })));
      })
      .catch(() => {
        // Fallback to basic partners list
        authFetch(`${API}/admin/partners`)
          .then((r) => r.ok ? r.json() : Promise.reject())
          .then((data) => {
            setPartners((data.partners || []).filter((p: {isActive: boolean}) => p.isActive).map((p: {id: string; name: string; companyName: string | null}) => ({ id: p.id, name: p.name, company_name: p.companyName })));
          })
          .catch((err) => console.error("[AdminOrders] fallback partners fetch failed:", err));
      });
  }, []);

  const loadAssignments = useCallback(() => {
    authFetch(`${API}/admin/partner-orders`)
      .then((r) => r.ok ? r.json() : Promise.reject())
      .then((data) => {
        const map: Record<string, string> = {};
        for (const po of (data.orders || [])) {
          map[po.order_id || po.orderId] = po.partner_name || po.partnerName || "Assigned";
        }
        setAssignedPartners(map);
      })
      .catch((err) => console.error("[AdminOrders] partner assignments fetch failed:", err));
  }, []);

  useEffect(() => { loadPartners(); loadAssignments(); }, [loadPartners, loadAssignments]);

  const loadAiPurchases = useCallback(async (statusFilter?: string, cursor?: string) => {
    setAiPurchasesLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter && statusFilter !== "all") params.set("status", statusFilter);
      if (cursor) params.set("cursor", cursor);
      const res = await authFetch(`${API}/admin/ai/credit-purchases?${params}`);
      if (res.ok) {
        const data = await res.json();
        setAiPurchases(cursor ? (prev) => [...prev, ...data.purchases] : data.purchases);
        setAiPurchaseStats(data.stats);
        setAiNextCursor(data.nextCursor);
      }
    } catch { /* silent */ }
    setAiPurchasesLoading(false);
  }, []);

  useEffect(() => {
    if (activeTab === "ai-purchases") loadAiPurchases(aiPurchaseFilter);
  }, [activeTab, aiPurchaseFilter, loadAiPurchases]);

  const loadRefundRequests = useCallback(async (statusFilter?: string) => {
    setRefundRequestsLoading(true);
    try {
      const params = statusFilter && statusFilter !== "all" ? `?status=${statusFilter}` : "";
      const res = await authFetch(`${API}/admin/refund-requests${params}`);
      if (res.ok) {
        const data = await res.json();
        setRefundRequests(data.requests || []);
      }
    } catch { /* silent */ }
    setRefundRequestsLoading(false);
  }, []);

  useEffect(() => {
    if (activeTab === "refund-requests") loadRefundRequests(refundFilter);
  }, [activeTab, refundFilter, loadRefundRequests]);

  // Also load count on page load for badge
  const [pendingRefundCount, setPendingRefundCount] = useState(0);
  useEffect(() => {
    authFetch(`${API}/admin/refund-requests?status=pending`)
      .then((r) => r.ok ? r.json() : { requests: [] })
      .then((data) => setPendingRefundCount((data.requests || []).length))
      .catch((err) => console.error("[AdminOrders] refund requests count fetch failed:", err));
  }, []);

  const processRefundRequest = async (reqId: string, action: "approve" | "reject", notes?: string) => {
    setProcessingRefundId(reqId);
    try {
      const res = await authFetch(`${API}/admin/refund-requests/${reqId}/process`, {
        method: "POST",
        body: JSON.stringify({ action, notes: notes || undefined }),
      });
      if (res.ok) {
        loadRefundRequests(refundFilter);
        setPendingRefundCount((c) => Math.max(0, c - 1));
        setRejectingRefundId(null);
        setRejectNotes("");
        load(); // reload orders too since status may have changed
      } else {
        const data = await res.json().catch(() => ({}));
        alert((data as {error?: string}).error || "Failed to process refund request");
      }
    } catch {
      alert("Failed to process refund request");
    }
    setProcessingRefundId(null);
  };

  const assignToPartner = async (orderId: string, partnerId: string) => {
    try {
      const res = await authFetch(`${API}/admin/orders/${orderId}/assign-partner`, {
        method: "POST",
        body: JSON.stringify({ partner_id: partnerId }),
      });
      if (res.ok) {
        setAssigningOrderId(null);
        loadAssignments();
      } else {
        const data = await res.json().catch(() => ({}));
        alert((data as {error?: string}).error || "Failed to assign partner");
      }
    } catch {
      alert("Failed to assign partner");
    }
  };

  // ---- Actions ----

  const updateStatus = async (orderId: string, status: string, fulfillmentStatus?: string, tracking?: { trackingNumber?: string; courier?: string }) => {
    await authFetch(`${API}/admin/orders/${orderId}/status`, {
      method: "PUT",
      body: JSON.stringify({ status, fulfillmentStatus, ...tracking }),
    });
    load();
  };

  const batchUpdate = async () => {
    if (selectedIds.size === 0) return;
    await authFetch(`${API}/admin/orders/batch-status`, {
      method: "PUT",
      body: JSON.stringify({
        orderIds: [...selectedIds],
        status: batchStatus || undefined,
        fulfillmentStatus: batchFulfillment || undefined,
      }),
    });
    setSelectedIds(new Set());
    setBatchStatus("");
    setBatchFulfillment("");
    load();
  };

  const loadNotes = async (orderId: string) => {
    setNotesOrderId(orderId);
    setNotesLoading(true);
    try {
      const res = await authFetch(`${API}/admin/orders/${orderId}/notes`);
      const data = await res.json();
      setNotes(data.notes || []);
    } catch { setNotes([]); }
    setNotesLoading(false);
  };

  const addNote = async () => {
    if (!notesOrderId || !newNote.trim()) return;
    await authFetch(`${API}/admin/orders/${notesOrderId}/notes`, {
      method: "POST",
      body: JSON.stringify({ note: newNote.trim() }),
    });
    setNewNote("");
    loadNotes(notesOrderId);
  };

  const loadTimeline = async (orderId: string) => {
    setTimelineOrderId(orderId);
    setTimelineLoading(true);
    try {
      const res = await authFetch(`${API}/admin/orders/${orderId}/timeline`);
      const data = await res.json();
      setTimeline(data.events || []);
    } catch { setTimeline([]); }
    setTimelineLoading(false);
  };

  const refundOrder = async () => {
    if (!refundOrderId || !refundReason.trim()) return;
    await authFetch(`${API}/admin/orders/${refundOrderId}/refund`, {
      method: "POST",
      body: JSON.stringify({ reason: refundReason.trim() }),
    });
    setRefundOrderId(null);
    setRefundReason("");
    load();
  };

  /** Download a file via the authenticated admin download endpoint */
  const downloadFileAuth = async (orderId: string, type: string, _fallbackFilename: string) => {
    try {
      const res = await authFetch(`${API}/admin/orders/${orderId}/download/${type}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert((data as { error?: string }).error || "Download failed.");
        return;
      }
      const data = await res.json() as { url: string; filename: string };
      // Fetch the actual file and download with print-ready filename
      const fileRes = await fetch(data.url);
      if (!fileRes.ok) { alert("Failed to fetch file."); return; }
      const blob = await fileRes.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = data.filename || _fallbackFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      alert("Failed to download file.");
    }
  };

  /** #10: Validate design JSON and return warnings */
  const validateDesign = (designJson: string | null, safezoneJson?: string | null): PrintWarning[] => {
    if (!designJson) return [];
    try {
      const data = JSON.parse(designJson);
      const objects = Array.isArray(data) ? data : data.objects || [];
      const warnings: PrintWarning[] = [];
      let safezone = { x: 170, y: 110, w: 160, h: 226 };
      if (safezoneJson) {
        try {
          const sz = JSON.parse(safezoneJson);
          if (typeof sz.x === "number" && typeof sz.y === "number" && typeof sz.width === "number" && typeof sz.height === "number") {
            safezone = { x: sz.x, y: sz.y, w: sz.width, h: sz.height };
          }
        } catch { /* use default */ }
      }
      for (const obj of objects) {
        if (!obj) continue;
        const hw = ((obj.width || 100) * (obj.scaleX || 1)) / 2;
        const hh = ((obj.height || 100) * (obj.scaleY || 1)) / 2;
        if (obj.x - hw < safezone.x || obj.x + hw > safezone.x + safezone.w ||
            obj.y - hh < safezone.y || obj.y + hh > safezone.y + safezone.h) {
          warnings.push({ type: "outside_safezone", message: `"${obj.name || obj.type || "Object"}" extends outside the safe print zone`, severity: "warning" });
        }
        if (obj.type === "image" && obj.width && obj.scaleX) {
          const printPx = obj.width * obj.scaleX * 3; // rough 300dpi estimate
          if (printPx < 600) {
            warnings.push({ type: "low_resolution", message: `"${obj.name || "Image"}" may print at low resolution`, severity: "error" });
          }
        }
        if (obj.type === "text" && obj.fontSize && obj.fontSize * (obj.scaleY || 1) < 8) {
          warnings.push({ type: "small_text", message: `"${obj.name || "Text"}" is very small and may not print clearly`, severity: "warning" });
        }
      }
      return warnings;
    } catch { return []; }
  };

  // ---- ZIP Helper Utilities ----

  /** Convert hex color to RGB */
  const hexToRgb = (hex: string): { r: number; g: number; b: number } => {
    const clean = hex.replace("#", "");
    const num = parseInt(clean.length === 3 ? clean.split("").map(c => c + c).join("") : clean, 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  };

  /** Convert RGB to approximate CMYK */
  const rgbToCmyk = (r: number, g: number, b: number): { c: number; m: number; y: number; k: number } => {
    const rr = r / 255, gg = g / 255, bb = b / 255;
    const k = 1 - Math.max(rr, gg, bb);
    if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
    return {
      c: Math.round(((1 - rr - k) / (1 - k)) * 100),
      m: Math.round(((1 - gg - k) / (1 - k)) * 100),
      y: Math.round(((1 - bb - k) / (1 - k)) * 100),
      k: Math.round(k * 100),
    };
  };

  /** Calculate relative luminance of a hex color */
  const luminance = (hex: string): number => {
    const { r, g, b } = hexToRgb(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  };

  /** Parse design JSON and extract all unique hex colors */
  const extractDesignColors = (designJson: string | null): string[] => {
    if (!designJson) return [];
    try {
      const data = JSON.parse(designJson);
      const objects = Array.isArray(data) ? data : data.objects || [];
      const colors = new Set<string>();
      for (const obj of objects) {
        if (!obj) continue;
        if (obj.fill && typeof obj.fill === "string" && /^#[0-9a-fA-F]{3,8}$/.test(obj.fill)) colors.add(obj.fill.toLowerCase());
        if (obj.stroke && typeof obj.stroke === "string" && /^#[0-9a-fA-F]{3,8}$/.test(obj.stroke)) colors.add(obj.stroke.toLowerCase());
        if (obj.color && typeof obj.color === "string" && /^#[0-9a-fA-F]{3,8}$/.test(obj.color)) colors.add(obj.color.toLowerCase());
        if (obj.fontColor && typeof obj.fontColor === "string" && /^#[0-9a-fA-F]{3,8}$/.test(obj.fontColor)) colors.add(obj.fontColor.toLowerCase());
        if (obj.backgroundColor && typeof obj.backgroundColor === "string" && /^#[0-9a-fA-F]{3,8}$/.test(obj.backgroundColor)) colors.add(obj.backgroundColor.toLowerCase());
      }
      return [...colors];
    } catch { return []; }
  };

  /** Resolve image URLs: prepend API base for relative /assets/ paths */
  const resolveImgUrl = (url: string): string => {
    if (!url) return url;
    if (url.startsWith("http")) return url;
    if (url.startsWith("data:")) return url;
    return `${API}${url.startsWith("/") ? "" : "/"}${url}`;
  };

  /** Generate a print-ready PNG blob at a given DPI (A4 with crop marks & bleed) */
  const generatePrintReadyBlob = async (imageUrl: string, order: AdminOrder, side: string, dpi: number): Promise<Blob | null> => {
    try {
      const resolvedUrl = resolveImgUrl(imageUrl);
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Failed to load image"));
        img.src = resolvedUrl;
      });

      const dpiScale = dpi / 72;
      const a4W = Math.round(210 * (dpi / 25.4));
      const a4H = Math.round(297 * (dpi / 25.4));
      const bleed = Math.round(3 * (dpi / 25.4));
      const cropLen = Math.round(10 * (dpi / 25.4));
      const totalW = a4W + bleed * 2;
      const totalH = a4H + bleed * 2;

      const canvas = document.createElement("canvas");
      canvas.width = totalW;
      canvas.height = totalH;
      const ctx = canvas.getContext("2d")!;

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, totalW, totalH);

      // #9: Auto-upscale low-res images with high quality smoothing
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      const designArea = { x: bleed, y: bleed, w: a4W, h: a4H };
      const scale = Math.min(designArea.w / img.width, designArea.h / img.height) * 0.85;
      const dw = img.width * scale;
      const dh = img.height * scale;
      const dx = designArea.x + (designArea.w - dw) / 2;
      const dy = designArea.y + (designArea.h - dh) / 2;
      ctx.drawImage(img, dx, dy, dw, dh);

      // Draw crop marks
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = Math.max(1, Math.round(0.25 * dpiScale));
      const corners = [
        [bleed, bleed],
        [bleed + a4W, bleed],
        [bleed, bleed + a4H],
        [bleed + a4W, bleed + a4H],
      ];
      for (const [cx, cy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx === bleed ? 0 : cx, cy);
        ctx.lineTo(cx === bleed ? bleed - cropLen * 0.3 : cx + cropLen * 0.3, cy);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx, cy === bleed ? 0 : cy);
        ctx.lineTo(cx, cy === bleed ? bleed - cropLen * 0.3 : cy + cropLen * 0.3);
        ctx.stroke();
      }

      ctx.fillStyle = "#999999";
      ctx.font = `${Math.round(8 * dpiScale)}px sans-serif`;
      ctx.fillText(`${order.order_ref} | ${side} | ${dpi} DPI | 3mm bleed`, bleed, totalH - bleed / 3);

      return await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((blob) => resolve(blob), "image/png");
      });
    } catch { return null; }
  };

  /** Generate a simplified SVG from design JSON */
  const generateDesignSvg = (designJson: string | null, side: string): string | null => {
    if (!designJson) return null;
    try {
      const data = JSON.parse(designJson);
      const objects = Array.isArray(data) ? data : data.objects || [];
      if (objects.length === 0) return null;

      const canvasW = data.canvasWidth || 500;
      const canvasH = data.canvasHeight || 600;
      const svgParts: string[] = [];

      svgParts.push(`<?xml version="1.0" encoding="UTF-8"?>`);
      svgParts.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${canvasW} ${canvasH}" width="${canvasW}" height="${canvasH}">`);
      svgParts.push(`  <title>Design - ${side}</title>`);

      for (const obj of objects) {
        if (!obj) continue;
        const x = obj.x || 0;
        const y = obj.y || 0;
        const w = (obj.width || 100) * (obj.scaleX || 1);
        const h = (obj.height || 100) * (obj.scaleY || 1);
        const rotation = obj.rotation || obj.angle || 0;
        const transform = rotation ? ` transform="rotate(${rotation} ${x} ${y})"` : "";
        const fill = obj.fill || obj.color || obj.fontColor || "#000000";
        const opacity = obj.opacity != null ? ` opacity="${obj.opacity}"` : "";

        if (obj.type === "text" || obj.type === "textbox") {
          const fontSize = (obj.fontSize || 16) * (obj.scaleY || 1);
          const fontWeight = obj.fontWeight || "normal";
          const fontStyle = obj.fontStyle || "normal";
          const textContent = (obj.text || obj.content || "").replace(/</g, "&lt;").replace(/>/g, "&gt;");
          svgParts.push(`  <text x="${x - w / 2}" y="${y}" fill="${fill}" font-size="${fontSize}" font-weight="${fontWeight}" font-style="${fontStyle}"${transform}${opacity}>${textContent}</text>`);
        } else if (obj.type === "image") {
          const src = obj.src || obj.url || "";
          if (src) {
            svgParts.push(`  <image x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" href="${src.replace(/&/g, "&amp;")}"${transform}${opacity} />`);
          }
        } else if (obj.type === "rect" || obj.type === "rectangle") {
          svgParts.push(`  <rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" fill="${fill}" stroke="${obj.stroke || "none"}" stroke-width="${obj.strokeWidth || 0}"${transform}${opacity} />`);
        } else if (obj.type === "circle" || obj.type === "ellipse") {
          const rx = w / 2, ry = h / 2;
          svgParts.push(`  <ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${obj.stroke || "none"}" stroke-width="${obj.strokeWidth || 0}"${transform}${opacity} />`);
        } else {
          // Generic fallback: render as rect
          svgParts.push(`  <rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" fill="${fill}" stroke="${obj.stroke || "none"}" stroke-width="${obj.strokeWidth || 0}"${transform}${opacity} />`);
        }
      }

      svgParts.push(`</svg>`);
      return svgParts.join("\n");
    } catch { return null; }
  };

  /** Generate color separation sheet as text */
  const generateColorSheet = (order: AdminOrder): string => {
    const frontColors = extractDesignColors(order.design_json);
    const backColors = extractDesignColors(order.design_json_back);
    const allColors = [...new Set([...frontColors, ...backColors])];

    if (allColors.length === 0) {
      return `COLOR SEPARATION SHEET\nOrder: ${order.order_ref}\n\nNo colors extracted from design data.`;
    }

    const lines: string[] = [
      `==========================================`,
      `  COLOR SEPARATION SHEET`,
      `  Order: ${order.order_ref}`,
      `  Generated: ${new Date().toLocaleDateString("en-ZA")}`,
      `==========================================`,
      ``,
      `Total unique colors: ${allColors.length}`,
      ``,
    ];

    for (const hex of allColors) {
      const rgb = hexToRgb(hex);
      const cmyk = rgbToCmyk(rgb.r, rgb.g, rgb.b);
      lines.push(`  ${hex.toUpperCase()}`);
      lines.push(`    RGB: ${rgb.r}, ${rgb.g}, ${rgb.b}`);
      lines.push(`    CMYK: C${cmyk.c}% M${cmyk.m}% Y${cmyk.y}% K${cmyk.k}%`);
      lines.push(``);
    }

    if (frontColors.length > 0) {
      lines.push(`--- FRONT DESIGN COLORS ---`);
      frontColors.forEach(c => lines.push(`  ${c.toUpperCase()}`));
      lines.push(``);
    }
    if (backColors.length > 0) {
      lines.push(`--- BACK DESIGN COLORS ---`);
      backColors.forEach(c => lines.push(`  ${c.toUpperCase()}`));
      lines.push(``);
    }

    lines.push(`==========================================`);
    return lines.join("\n");
  };

  /** Generate a placement guide PNG as a blob */
  const generatePlacementGuide = async (order: AdminOrder): Promise<Blob | null> => {
    try {
      const W = 600, H = 800;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d")!;

      // Background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);

      // Title
      ctx.fillStyle = "#111111";
      ctx.font = "bold 18px sans-serif";
      ctx.fillText(`Placement Guide — ${order.order_ref}`, 20, 30);
      ctx.font = "13px sans-serif";
      ctx.fillStyle = "#666666";
      ctx.fillText(`${order.product_name || "T-Shirt"} | Size: ${order.tshirt_size || "N/A"} | Color: ${order.tshirt_color || "N/A"}`, 20, 52);

      // T-shirt outline
      const shirtX = 100, shirtY = 80, shirtW = 400, shirtH = 520;
      ctx.strokeStyle = "#cccccc";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 4]);
      ctx.strokeRect(shirtX, shirtY, shirtW, shirtH);
      ctx.setLineDash([]);

      // T-shirt label
      ctx.fillStyle = "#999999";
      ctx.font = "12px sans-serif";
      ctx.fillText("T-Shirt Body", shirtX + 4, shirtY - 6);

      // Print area (A4: 210x297mm scaled to fit)
      const printAreaScale = Math.min((shirtW - 40) / 210, (shirtH - 40) / 297);
      const printW = Math.round(210 * printAreaScale);
      const printH = Math.round(297 * printAreaScale);
      const printX = shirtX + (shirtW - printW) / 2;
      const printY = shirtY + (shirtH - printH) / 2;

      ctx.strokeStyle = "#3b82f6";
      ctx.lineWidth = 2;
      ctx.strokeRect(printX, printY, printW, printH);

      // Print area label
      ctx.fillStyle = "#3b82f6";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText("Print Area: 210mm x 297mm (A4)", printX, printY - 6);

      // Design position — parse design_json to approximate
      let designInfo = "Design covers full print area";
      if (order.design_json) {
        try {
          const data = JSON.parse(order.design_json);
          const objects = Array.isArray(data) ? data : data.objects || [];
          if (objects.length > 0) {
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            for (const obj of objects) {
              if (!obj) continue;
              const ow = (obj.width || 100) * (obj.scaleX || 1);
              const oh = (obj.height || 100) * (obj.scaleY || 1);
              const ox = (obj.x || 0) - ow / 2;
              const oy = (obj.y || 0) - oh / 2;
              minX = Math.min(minX, ox);
              minY = Math.min(minY, oy);
              maxX = Math.max(maxX, ox + ow);
              maxY = Math.max(maxY, oy + oh);
            }
            const canvasW = data.canvasWidth || 500;
            const canvasH = data.canvasHeight || 600;
            // Map design bounds to print area
            const dsx = printX + (minX / canvasW) * printW;
            const dsy = printY + (minY / canvasH) * printH;
            const dsw = ((maxX - minX) / canvasW) * printW;
            const dsh = ((maxY - minY) / canvasH) * printH;

            ctx.strokeStyle = "#ef4444";
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 3]);
            ctx.strokeRect(dsx, dsy, dsw, dsh);
            ctx.setLineDash([]);

            const designWmm = Math.round(((maxX - minX) / canvasW) * 210);
            const designHmm = Math.round(((maxY - minY) / canvasH) * 297);
            designInfo = `Design area: ~${designWmm}mm x ${designHmm}mm`;

            ctx.fillStyle = "#ef4444";
            ctx.font = "11px sans-serif";
            ctx.fillText(`${designWmm}mm x ${designHmm}mm`, dsx, dsy - 4);
          }
        } catch { /* use default */ }
      }

      // Bottom info
      ctx.fillStyle = "#333333";
      ctx.font = "12px sans-serif";
      const bottomY = shirtY + shirtH + 30;
      ctx.fillText(`Print Dimensions: 210mm x 297mm (A4 at 300 DPI = 2480 x 3508 px)`, 20, bottomY);
      ctx.fillText(designInfo, 20, bottomY + 20);
      ctx.fillText(`Bleed: 3mm | Safe Zone: 5mm from edges`, 20, bottomY + 40);
      ctx.fillText(`T-Shirt Color: ${order.tshirt_color || "N/A"}`, 20, bottomY + 60);

      return await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((blob) => resolve(blob), "image/png");
      });
    } catch { return null; }
  };

  /** Generate a packing slip as text */
  const generatePackingSlip = (order: AdminOrder): string => {
    return [
      `==========================================`,
      `  PACKING SLIP`,
      `==========================================`,
      ``,
      `Store: ${order.seller_name || order.store_slug || "Zomieks"}`,
      `Order Ref: ${order.order_ref}`,
      `Date: ${new Date(order.created_at).toLocaleDateString("en-ZA")}`,
      ``,
      `--- ITEM ---`,
      `Product: ${order.product_name || "Custom T-Shirt"}`,
      `Size: ${order.tshirt_size || "N/A"}`,
      `Color: ${order.tshirt_color || "N/A"}`,
      `Quantity: ${order.quantity}`,
      ``,
      `--- SHIP TO ---`,
      `Name: ${order.buyer_name || "N/A"}`,
      `Address: ${order.shipping_address || "N/A"}`,
      ``,
      `==========================================`,
      `  Thank you for your order!`,
      `  Questions? Contact the store directly.`,
      `==========================================`,
    ].join("\n");
  };

  /** Generate white underbase layer for dark shirts (white silhouette of all non-transparent design areas) */
  const generateWhiteUnderbase = async (imageUrl: string, order: AdminOrder, side: string): Promise<Blob | null> => {
    try {
      const resolvedUrl = resolveImgUrl(imageUrl);
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Failed to load image"));
        img.src = resolvedUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d")!;

      // Draw original image to read pixel data
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const pixels = imageData.data;

      // Create white underbase: every non-transparent pixel becomes white
      for (let i = 0; i < pixels.length; i += 4) {
        const alpha = pixels[i + 3];
        if (alpha > 10) { // threshold: > ~4% opacity
          pixels[i] = 255;     // R
          pixels[i + 1] = 255; // G
          pixels[i + 2] = 255; // B
          // Keep original alpha
        }
      }

      ctx.putImageData(imageData, 0, 0);

      return await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((blob) => resolve(blob), "image/png");
      });
    } catch { return null; }
  };

  /** #2: Generate enhanced print instruction sheet with CMYK colors, dimensions, and placement info */
  const generateInstructionSheet = (order: AdminOrder): string => {
    const warnings = validateDesign(order.design_json, order.front_safezone_json);
    const warningsBack = validateDesign(order.design_json_back, order.back_safezone_json);
    const allWarnings = [...warnings, ...warningsBack];
    const frontColors = extractDesignColors(order.design_json);
    const backColors = extractDesignColors(order.design_json_back);
    const allColors = [...new Set([...frontColors, ...backColors])];
    const isDarkShirt = order.tshirt_color ? luminance(order.tshirt_color.startsWith("#") ? order.tshirt_color : "#ffffff") < 0.4 : false;

    const lines: string[] = [
      `======================================`,
      `  PRINT INSTRUCTION SHEET`,
      `  Zomieks POD — ${new Date().toLocaleDateString("en-ZA")}`,
      `======================================`,
      ``,
      `ORDER: ${order.order_ref}`,
      `DATE: ${new Date(order.created_at).toLocaleString("en-ZA")}`,
      ``,
      `--- PRODUCT ---`,
      `Name: ${order.product_name || "N/A"}`,
      `Color: ${order.tshirt_color || "N/A"}${isDarkShirt ? " (DARK — white underbase recommended)" : ""}`,
      `Size: ${order.tshirt_size || "N/A"}`,
      `Quantity: ${order.quantity}`,
      ``,
      `--- PRINT SPECIFICATIONS ---`,
      `Print Area: 210mm x 297mm (A4)`,
      `Bleed: 3mm all sides`,
      `Safe Zone: 5mm from trim edge`,
      `Front Design: ${order.design_image_url ? "YES" : "NO"}`,
      `Back Design: ${order.design_image_url_back ? "YES" : "NO"}`,
      `Export DPI Options: 300 DPI (standard), 600 DPI (high quality)`,
      `Pixel Dimensions at 300 DPI: 2480 x 3508 px`,
      `Pixel Dimensions at 600 DPI: 4961 x 7016 px`,
      ``,
      `--- CUSTOMER ---`,
      `Name: ${order.buyer_name || "N/A"}`,
      `Email: ${order.buyer_email}`,
      `Shipping: ${order.shipping_address || "N/A"}`,
      ``,
      `--- SELLER ---`,
      `Seller: ${order.seller_name || order.store_slug || "N/A"}`,
      ``,
    ];

    // CMYK Color Profile section (#10)
    if (allColors.length > 0) {
      lines.push(`--- COLOR PROFILE (CMYK APPROXIMATION) ---`);
      lines.push(`Note: CMYK values are approximate conversions from RGB.`);
      lines.push(`For precise color matching, use a calibrated ICC profile.`);
      lines.push(``);
      for (const hex of allColors) {
        const rgb = hexToRgb(hex);
        const cmyk = rgbToCmyk(rgb.r, rgb.g, rgb.b);
        lines.push(`  ${hex.toUpperCase()}  |  RGB(${rgb.r}, ${rgb.g}, ${rgb.b})  |  CMYK(${cmyk.c}%, ${cmyk.m}%, ${cmyk.y}%, ${cmyk.k}%)`);
      }
      lines.push(``);
    }

    // Placement info
    if (order.design_json) {
      try {
        const data = JSON.parse(order.design_json);
        const objects = Array.isArray(data) ? data : data.objects || [];
        if (objects.length > 0) {
          const canvasW = data.canvasWidth || 500;
          const canvasH = data.canvasHeight || 600;
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
          for (const obj of objects) {
            if (!obj) continue;
            const ow = (obj.width || 100) * (obj.scaleX || 1);
            const oh = (obj.height || 100) * (obj.scaleY || 1);
            const ox = (obj.x || 0) - ow / 2;
            const oy = (obj.y || 0) - oh / 2;
            minX = Math.min(minX, ox); minY = Math.min(minY, oy);
            maxX = Math.max(maxX, ox + ow); maxY = Math.max(maxY, oy + oh);
          }
          const designWmm = Math.round(((maxX - minX) / canvasW) * 210);
          const designHmm = Math.round(((maxY - minY) / canvasH) * 297);
          const offsetXmm = Math.round((minX / canvasW) * 210);
          const offsetYmm = Math.round((minY / canvasH) * 297);
          lines.push(`--- DESIGN PLACEMENT (FRONT) ---`);
          lines.push(`Design Size: ~${designWmm}mm x ${designHmm}mm`);
          lines.push(`Offset from Top-Left: ${offsetXmm}mm x ${offsetYmm}mm`);
          lines.push(`Object Count: ${objects.length}`);
          lines.push(``);
        }
      } catch { /* skip */ }
    }

    // Dark shirt warning
    if (isDarkShirt) {
      lines.push(`--- DARK SHIRT NOTICE ---`);
      lines.push(`T-shirt color is dark. A white underbase layer has been`);
      lines.push(`included in the ZIP (white-underbase-*.png).`);
      lines.push(`Print the underbase FIRST for DTG printing.`);
      lines.push(``);
    }

    // Warnings
    if (allWarnings.length > 0) {
      lines.push(`--- WARNINGS ---`);
      for (const w of allWarnings) {
        lines.push(`[${w.severity.toUpperCase()}] ${w.message}`);
      }
    } else {
      lines.push(`--- NO WARNINGS ---`);
    }

    lines.push(``);
    lines.push(`--- ZIP CONTENTS ---`);
    lines.push(`This ZIP includes:`);
    lines.push(`  - Print-ready PNGs (300 DPI & 600 DPI, front & back)`);
    lines.push(`  - Original print files & mockups`);
    lines.push(`  - SVG vector exports`);
    lines.push(`  - Color separation sheet`);
    lines.push(`  - Size/placement guide`);
    lines.push(`  - Packing slip`);
    if (isDarkShirt) lines.push(`  - White underbase layer`);
    lines.push(`  - This instruction sheet`);
    lines.push(``);
    lines.push(`======================================`);
    lines.push(`  END OF INSTRUCTION SHEET`);
    lines.push(`======================================`);
    return lines.join("\n");
  };

  /** Download all files for a single order — comprehensive ZIP with progress tracking */
  const downloadAllForOrder = async (order: AdminOrder) => {
    setDownloadingZip(true);
    setZipFilesDone(0);

    const isDark = order.tshirt_color
      ? luminance(order.tshirt_color.startsWith("#") ? order.tshirt_color : "#ffffff") < 0.4
      : false;
    const hasBack = !!(order.design_image_url_back || order.design_image_url_back);
    const total =
      4 + // print-front/back, mockup-front/back (attempted regardless)
      (order.design_image_url ? 2 : 0) + // 300 + 600 DPI front
      (order.design_image_url_back ? 2 : 0) + // 300 + 600 DPI back
      (order.design_json ? 1 : 0) + (order.design_json_back ? 1 : 0) + // SVG
      1 + // color sheet
      1 + // placement guide
      1 + // packing slip
      (isDark && order.design_image_url ? 1 : 0) +
      (isDark && order.design_image_url_back ? 1 : 0) +
      1; // instruction sheet
    setZipFilesTotal(total);

    let done = 0;
    const tick = (label: string) => {
      done++;
      setZipFilesDone(done);
      setZipProgress(label);
    };

    const JSZip = await getJSZip();
    const zip = new JSZip();
    const ref = order.order_ref;
    const slug = (order.product_name || "design").replace(/\s+/g, "-");

    const fetchFile = async (url: string): Promise<Blob | null> => {
      try { const res = await fetch(url); return res.ok ? await res.blob() : null; } catch { return null; }
    };

    // 1. Original print & mockup files
    const types = ["print-front", "print-back", "mockup-front", "mockup-back"];
    for (const type of types) {
      try {
        const res = await authFetch(`${API}/admin/orders/${order.id}/download/${type}`);
        if (res.ok) {
          const data = await res.json() as { url: string; filename: string };
          const blob = await fetchFile(data.url);
          if (blob) zip.file(data.filename, blob);
        }
      } catch { /* skip */ }
      tick(`Fetching ${type}...`);
    }

    // 2. Print-ready PNGs at 300 DPI
    if (order.design_image_url) {
      try { const b = await generatePrintReadyBlob(order.design_image_url, order, "front", 300); if (b) zip.file(`printready-${ref}-front-300dpi.png`, b); } catch { /* skip */ }
      tick("300 DPI front...");
    }
    if (order.design_image_url_back) {
      try { const b = await generatePrintReadyBlob(order.design_image_url_back, order, "back", 300); if (b) zip.file(`printready-${ref}-back-300dpi.png`, b); } catch { /* skip */ }
      tick("300 DPI back...");
    }

    // 3. Print-ready PNGs at 600 DPI
    if (order.design_image_url) {
      try { const b = await generatePrintReadyBlob(order.design_image_url, order, "front", 600); if (b) zip.file(`printready-${ref}-front-600dpi.png`, b); } catch { /* skip */ }
      tick("600 DPI front...");
    }
    if (order.design_image_url_back) {
      try { const b = await generatePrintReadyBlob(order.design_image_url_back, order, "back", 600); if (b) zip.file(`printready-${ref}-back-600dpi.png`, b); } catch { /* skip */ }
      tick("600 DPI back...");
    }

    // 4. SVG Vector Export
    if (order.design_json) {
      try { const s = generateDesignSvg(order.design_json, "front"); if (s) zip.file(`vector-${ref}-front.svg`, s); } catch { /* skip */ }
      tick("SVG front...");
    }
    if (order.design_json_back) {
      try { const s = generateDesignSvg(order.design_json_back, "back"); if (s) zip.file(`vector-${ref}-back.svg`, s); } catch { /* skip */ }
      tick("SVG back...");
    }

    // 5. Color sheet
    try { zip.file(`colors-${ref}.txt`, generateColorSheet(order)); } catch { /* skip */ }
    tick("Color sheet...");

    // 6. Placement Guide
    try { const g = await generatePlacementGuide(order); if (g) zip.file(`placement-guide-${ref}.png`, g); } catch { /* skip */ }
    tick("Placement guide...");

    // 7. Packing Slip
    try { zip.file(`packing-slip-${ref}.txt`, generatePackingSlip(order)); } catch { /* skip */ }
    tick("Packing slip...");

    // 8. White underbase for dark shirts
    if (isDark) {
      if (order.design_image_url) {
        try { const b = await generateWhiteUnderbase(order.design_image_url, order, "front"); if (b) zip.file(`white-underbase-${ref}-front.png`, b); } catch { /* skip */ }
        tick("White underbase front...");
      }
      if (order.design_image_url_back) {
        try { const b = await generateWhiteUnderbase(order.design_image_url_back, order, "back"); if (b) zip.file(`white-underbase-${ref}-back.png`, b); } catch { /* skip */ }
        tick("White underbase back...");
      }
    }

    // 9. Instruction sheet
    try { zip.file(`instructions-${ref}.txt`, generateInstructionSheet(order)); } catch { /* skip */ }
    tick("Instruction sheet...");

    // Generate and download
    setZipProgress("Compressing...");
    try {
      const content = await zip.generateAsync({ type: "blob" });
      const blobUrl = URL.createObjectURL(content);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `${ref}_${slug}_x${order.quantity}_all.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
      // Mark order as downloaded
      authFetch(`${API}/admin/orders/${order.id}/mark-downloaded`, { method: "POST" }).catch((err) => console.error("[AdminOrders] mark-downloaded failed:", err));
      load();
    } catch {
      alert("ZIP generation failed.");
    } finally {
      setDownloadingZip(false);
      setZipProgress("");
      setZipFilesDone(0);
      setZipFilesTotal(0);
    }
    void hasBack; // suppress unused warning
  };

  /** #1: ZIP bundle download — batch download all selected orders as a single ZIP */
  const downloadBatchPrintFiles = async () => {
    if (selectedIds.size === 0) return;
    setDownloadingZip(true);
    try {
      const JSZip = await getJSZip();
    const zip = new JSZip();
      const selectedOrders = orders.filter(o => selectedIds.has(o.id));

      for (const order of selectedOrders) {
        const folderName = `${order.order_ref}_${(order.product_name || "design").replace(/\s+/g, "-")}_x${order.quantity}`;
        const folder = zip.folder(folderName)!;

        const types = ["print-front", "print-back", "mockup-front", "mockup-back"];
        for (const type of types) {
          try {
            const res = await authFetch(`${API}/admin/orders/${order.id}/download/${type}`);
            if (!res.ok) continue;
            const data = await res.json() as { url: string; filename: string };
            const fileRes = await fetch(data.url);
            if (!fileRes.ok) continue;
            const blob = await fileRes.blob();
            folder.file(data.filename, blob);
          } catch { /* skip */ }
        }

        // Add instruction sheet per order
        folder.file(`instruction-${order.order_ref}.txt`, generateInstructionSheet(order));
      }

      const content = await zip.generateAsync({ type: "blob" });
      const blobUrl = URL.createObjectURL(content);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `print-bundle-${new Date().toISOString().slice(0, 10)}-${selectedOrders.length}orders.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);

      // #9: Prompt to update status after download
      setShowBatchConfirm(true);
    } catch {
      alert("ZIP download failed. Please try again.");
    } finally {
      setDownloadingZip(false);
    }
  };

  /** #3: PDF-like print-ready export with crop marks and bleed (300 DPI PNG) */
  const downloadPrintReady = async (order: AdminOrder, side: "front" | "back") => {
    const url = side === "front" ? order.design_image_url : order.design_image_url_back;
    if (!url) { alert(`No ${side} design available.`); return; }
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Failed to load image"));
        img.src = url;
      });

      // A4 at selected DPI: 210mm x 297mm
      const dpiScale = exportDpi / 72;
      const a4W = Math.round(210 * (exportDpi / 25.4));
      const a4H = Math.round(297 * (exportDpi / 25.4));
      const bleed = Math.round(3 * (exportDpi / 25.4)); // 3mm bleed
      const cropLen = Math.round(10 * (exportDpi / 25.4)); // 10mm crop mark length
      const totalW = a4W + bleed * 2;
      const totalH = a4H + bleed * 2;

      const canvas = document.createElement("canvas");
      canvas.width = totalW;
      canvas.height = totalH;
      const ctx = canvas.getContext("2d")!;

      // White background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, totalW, totalH);

      // Draw design centered on the A4 area (within bleed)
      const designArea = { x: bleed, y: bleed, w: a4W, h: a4H };
      const scale = Math.min(designArea.w / img.width, designArea.h / img.height) * 0.85;
      const dw = img.width * scale;
      const dh = img.height * scale;
      const dx = designArea.x + (designArea.w - dw) / 2;
      const dy = designArea.y + (designArea.h - dh) / 2;
      ctx.drawImage(img, dx, dy, dw, dh);

      // Draw crop marks (thin black lines at corners of the A4 area)
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = Math.max(1, Math.round(0.25 * dpiScale)); // 0.25pt line
      const corners = [
        [bleed, bleed], // top-left
        [bleed + a4W, bleed], // top-right
        [bleed, bleed + a4H], // bottom-left
        [bleed + a4W, bleed + a4H], // bottom-right
      ];
      for (const [cx, cy] of corners) {
        // Horizontal marks
        ctx.beginPath();
        ctx.moveTo(cx === bleed ? 0 : cx, cy);
        ctx.lineTo(cx === bleed ? bleed - cropLen * 0.3 : cx + cropLen * 0.3, cy);
        ctx.stroke();
        // Vertical marks
        ctx.beginPath();
        ctx.moveTo(cx, cy === bleed ? 0 : cy);
        ctx.lineTo(cx, cy === bleed ? bleed - cropLen * 0.3 : cy + cropLen * 0.3);
        ctx.stroke();
      }

      // Add metadata text
      ctx.fillStyle = "#999999";
      ctx.font = `${Math.round(8 * dpiScale)}px sans-serif`;
      ctx.fillText(`${order.order_ref} | ${side} | ${exportDpi} DPI | 3mm bleed`, bleed, totalH - bleed / 3);

      canvas.toBlob((blob) => {
        if (!blob) return;
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = `printready-${order.order_ref}-${side}-${exportDpi}dpi.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(blobUrl);
      }, "image/png");
    } catch {
      alert("Failed to generate print-ready file.");
    }
  };

  /** Bulk status update after batch download — set selected orders to "printing" */
  const batchMarkPrinting = async () => {
    if (selectedIds.size === 0) return;
    await authFetch(`${API}/admin/orders/batch-status`, {
      method: "PUT",
      body: JSON.stringify({
        orderIds: [...selectedIds],
        fulfillmentStatus: "printing",
      }),
    });
    setShowBatchConfirm(false);
    setSelectedIds(new Set());
    load();
  };

  /** Open a new tab with a browser-printable print sheet for the order (Ctrl+P to print) */
  const openPrintSheet = (order: AdminOrder) => {
    const frontSrc = order.mockup_image_url_front || order.design_image_url || "";
    const backSrc = order.mockup_image_url_back || order.design_image_url_back || "";
    const swatchStyle = `display:inline-block;width:16px;height:16px;border-radius:50%;background:${order.tshirt_color || "#fff"};border:1px solid #ccc;vertical-align:middle;margin-right:6px`;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Print Sheet — ${order.order_ref}</title>
<style>
  body{font-family:Arial,sans-serif;margin:0;padding:24px;color:#111;font-size:13px}
  h1{font-size:18px;margin:0 0 4px}
  .meta{color:#555;margin-bottom:16px;font-size:12px}
  .sides{display:flex;gap:24px;flex-wrap:wrap;margin-bottom:20px}
  .side{flex:1;min-width:200px;max-width:340px;text-align:center}
  .side-label{font-weight:700;font-size:11px;text-transform:uppercase;letter-spacing:.06em;margin-bottom:8px;color:#374151}
  .side img{max-width:100%;border:1px solid #e5e7eb;border-radius:6px}
  .no-img{border:1px dashed #d1d5db;border-radius:6px;height:220px;display:flex;align-items:center;justify-content:center;color:#9ca3af;font-size:12px}
  .info{border:1px solid #e5e7eb;border-radius:6px;padding:12px;font-size:12px;line-height:1.7}
  .info dt{font-weight:700;float:left;width:110px;color:#6b7280}
  .info dd{margin-left:116px}
  @media print{button{display:none}body{padding:8px}.sides img{max-height:280px}}
</style></head><body>
<h1>Print Job — ${order.order_ref}</h1>
<div class="meta">${new Date(order.created_at).toLocaleString("en-ZA")} &middot; ${order.product_name || "Product"}</div>
<div class="sides">
  <div class="side">
    <div class="side-label">&#128444; Front Side</div>
    ${frontSrc ? `<img src="${frontSrc}" alt="Front" crossorigin="anonymous" />` : `<div class="no-img">No front design</div>`}
  </div>
  <div class="side">
    <div class="side-label">&#128444; Back Side</div>
    ${backSrc ? `<img src="${backSrc}" alt="Back" crossorigin="anonymous" />` : `<div class="no-img">No back design</div>`}
  </div>
</div>
<dl class="info">
  <dt>Order Ref</dt><dd>${order.order_ref}</dd>
  <dt>Product</dt><dd>${order.product_name || "N/A"}</dd>
  <dt>T-Shirt Color</dt><dd><span style="${swatchStyle}"></span>${order.tshirt_color || "N/A"}</dd>
  <dt>Size</dt><dd>${order.tshirt_size || "N/A"}</dd>
  <dt>Quantity</dt><dd>${order.quantity}</dd>
  <dt>Customer</dt><dd>${order.buyer_name || "N/A"} &lt;${order.buyer_email}&gt;</dd>
  <dt>Ship To</dt><dd>${(order.shipping_address || "N/A").replace(/\n/g, "<br>")}</dd>
  <dt>Front Design</dt><dd>${order.design_image_url ? "YES" : "NO"}</dd>
  <dt>Back Design</dt><dd>${order.design_image_url_back ? "YES" : "NO"}</dd>
</dl>
<br><button onclick="window.print()">Print this page</button>
</body></html>`;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  /** Copy order details to clipboard as formatted text */
  const copyOrderDetails = (order: AdminOrder) => {
    const text = [
      `ORDER: ${order.order_ref}`,
      `Product: ${order.product_name || "N/A"}`,
      `Color: ${order.tshirt_color || "N/A"}`,
      `Size: ${order.tshirt_size || "N/A"}  |  Qty: ${order.quantity}`,
      `Front design: ${order.design_image_url ? "YES" : "NO"}  |  Back design: ${order.design_image_url_back ? "YES" : "NO"}`,
      `Customer: ${order.buyer_name || "N/A"}`,
      `Email: ${order.buyer_email}`,
      `Ship to: ${order.shipping_address || "N/A"}`,
    ].join("\n");
    navigator.clipboard.writeText(text).then(() => {
      setCopiedDetails(true);
      setTimeout(() => setCopiedDetails(false), 1500);
    }).catch((err) => console.error("[AdminOrders] clipboard copy failed:", err));
  };

  const downloadMockup = (order: AdminOrder, side: "front" | "back") => {
    const url = side === "front" ? order.mockup_image_url_front : order.mockup_image_url_back;
    if (!url) { alert(`No ${side} mockup available.`); return; }
    const slug = (order.product_name || "design").replace(/\s+/g, "-");
    downloadFileAuth(order.id, `mockup-${side}`, `mockup-${side}-${order.order_ref}-${slug}.png`);
  };

  const downloadPrintFile = (order: AdminOrder, side: "front" | "back") => {
    const url = side === "front" ? order.design_image_url : order.design_image_url_back;
    if (!url) { alert(`No ${side} print file available.`); return; }
    const slug = (order.product_name || "design").replace(/\s+/g, "-");
    downloadFileAuth(order.id, `print-${side}`, `print-A4-${side}-${order.order_ref}-${slug}.png`);
  };

  // ---- Derived data ----
  const filtered = filter === "all" ? orders : orders.filter((o) => o.status === filter);
  const confirmedOrders = orders.filter((o) => o.status !== "pending_payment" && o.status !== "payment_failed");
  const totalRevenue = confirmedOrders.reduce((s, o) => s + (o.subtotal || 0), 0);
  const totalFees = confirmedOrders.reduce((s, o) => s + (o.platform_fee || 0), 0);

  // Print queue: orders in processing/submitted/printing
  const printQueue = orders
    .filter((o) => ["processing", "submitted", "printing"].includes(o.fulfillment_status))
    .filter((o) => {
      // #8: Download status filter
      if (downloadFilter === "downloaded") return !!o.print_downloaded_at;
      if (downloadFilter === "not-downloaded") return !o.print_downloaded_at;
      return true;
    })
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  const processingCount = printQueue.filter((o) => o.fulfillment_status === "processing").length;
  const printingCount = printQueue.filter((o) => o.fulfillment_status === "printing").length;
  const submittedCount = printQueue.filter((o) => o.fulfillment_status === "submitted").length;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const displayedOrders = activeTab === "print-queue" ? printQueue : filtered;
    if (selectedIds.size === displayedOrders.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(displayedOrders.map((o) => o.id)));
    }
  };

  const openDetailModal = (order: AdminOrder) => {
    setDetailOrder(order);
    setDetailPaymentStatus(order.status);
    setDetailFulfillmentStatus(order.fulfillment_status);
    setDetailTrackingOpen(false);
    setDetailTrackingNumber(order.tracking_number || "");
    setDetailCourier(order.courier || "");
  };

  // Keep detail modal in sync when orders reload
  useEffect(() => {
    if (detailOrder) {
      const updated = orders.find(o => o.id === detailOrder.id);
      if (updated) {
        setDetailOrder(updated);
        setDetailPaymentStatus(updated.status);
        setDetailFulfillmentStatus(updated.fulfillment_status);
      }
    }
  }, [orders]); // eslint-disable-line react-hooks/exhaustive-deps

  const statusClass = (status: string) =>
    `badge badge--${({ pending_payment: "pending", paid: "paid", payment_failed: "cancelled", completed: "published", shipped: "shipped", delivered: "delivered", cancelled: "cancelled", refunded: "pending" }[status]) ?? "draft"}`;

  const fulfillmentClass = (status: string) =>
    `badge badge--${({ awaiting_payment: "pending", processing: "pending", submitted: "draft", printing: "paid", shipped: "shipped", delivered: "delivered", cancelled: "cancelled" }[status]) ?? "draft"}`;

  const eventIcon = (type: string) => {
    switch (type) {
      case "status_change": return "S";
      case "fulfillment_change": return "F";
      case "tracking_added": return "T";
      case "note_added": return "N";
      case "refund": return "R";
      default: return "E";
    }
  };

  const eventLabel = (e: OrderEvent) => {
    switch (e.event_type) {
      case "status_change":
        return `Status changed from "${e.old_value}" to "${e.new_value}"`;
      case "fulfillment_change":
        return `Fulfillment changed from "${e.old_value}" to "${e.new_value}"`;
      case "tracking_added":
        return `Tracking added: ${e.new_value}`;
      case "note_added":
        return `Note: ${e.new_value}`;
      case "refund":
        return `Order refunded (was "${e.old_value}")`;
      default:
        return e.event_type;
    }
  };

  // ---- Modal backdrop helper ----
  const Modal = ({ onClose, title, children, wide }: { onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) => (
    <div style={{ position: "fixed", inset: 0, zIndex: 400, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 200 }} onClick={onClose} />
      <div style={{
        position: "relative", background: "#ffffff", borderRadius: 12, padding: "24px",
        maxWidth: wide ? 720 : 560, width: "90%", maxHeight: "85vh", overflow: "auto",
        boxShadow: "0 16px 48px rgba(0,0,0,0.2)", zIndex: 300,
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h3 style={{ margin: 0, fontSize: "1.1rem", color: "#111" }}>{title}</h3>
          <button type="button" onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.2rem", color: "#888", padding: "4px 8px" }}>X</button>
        </div>
        {children}
      </div>
    </div>
  );

  const displayedOrders = activeTab === "print-queue" ? printQueue : filtered;

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Orders & Print Files</h1>
        <p className="page-header__subtitle">
          Manage all platform orders. Download print-ready design files for fulfilment.
        </p>
      </div>

      {/* Stats */}
      <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div className="stat-card__label">Total Orders</div>
          <div className="stat-card__value">{confirmedOrders.length}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div className="stat-card__label">Revenue</div>
          <div className="stat-card__value" style={{ color: "#8b5cf6" }}>R{totalRevenue.toFixed(2)}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: -6, right: -6, fontSize: "1.3rem", opacity: 0.5, width: 40, height: 40, borderRadius: "50%", background: "rgba(6,182,212,0.1)", display: "flex", alignItems: "center", justifyContent: "center" }}>🏦</div>
          <div className="stat-card__label">Platform Fee Revenue</div>
          <div className="stat-card__value" style={{ color: "#06b6d4" }}>R{totalFees.toFixed(2)}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div className="stat-card__label">Needs Fulfilment</div>
          <div className="stat-card__value" style={{ color: "#f59e0b" }}>
            {orders.filter((o) => o.status === "paid").length}
          </div>
        </div>
      </div>

      {/* Tab switcher */}
      <div style={{
        display: "flex", gap: "var(--space-2)", marginBottom: "var(--space-4)",
        borderBottom: "2px solid var(--glass-border, #e5e7eb)",
      }}>
        <button
          type="button"
          onClick={() => { setActiveTab("orders"); setSelectedIds(new Set()); }}
          style={{
            padding: "8px 16px", border: "none", cursor: "pointer", fontSize: "0.85rem", fontWeight: 600,
            background: "none", color: activeTab === "orders" ? "var(--color-primary)" : "var(--color-text-muted)",
            borderBottom: activeTab === "orders" ? "2px solid var(--color-primary)" : "2px solid transparent",
            marginBottom: -2,
          }}
        >
          All Orders
        </button>
        <button
          type="button"
          onClick={() => { setActiveTab("print-queue"); setSelectedIds(new Set()); }}
          style={{
            padding: "8px 16px", border: "none", cursor: "pointer", fontSize: "0.85rem", fontWeight: 600,
            background: "none", color: activeTab === "print-queue" ? "var(--color-primary)" : "var(--color-text-muted)",
            borderBottom: activeTab === "print-queue" ? "2px solid var(--color-primary)" : "2px solid transparent",
            marginBottom: -2,
          }}
        >
          Print Queue ({printQueue.length})
        </button>
        <button
          type="button"
          onClick={() => { setActiveTab("ai-purchases"); setSelectedIds(new Set()); }}
          style={{
            padding: "8px 16px", border: "none", cursor: "pointer", fontSize: "0.85rem", fontWeight: 600,
            background: "none", color: activeTab === "ai-purchases" ? "var(--color-primary)" : "var(--color-text-muted)",
            borderBottom: activeTab === "ai-purchases" ? "2px solid var(--color-primary)" : "2px solid transparent",
            marginBottom: -2,
          }}
        >
          AI Purchases
        </button>
        <button
          type="button"
          onClick={() => { setActiveTab("refund-requests"); setSelectedIds(new Set()); }}
          style={{
            padding: "8px 16px", border: "none", cursor: "pointer", fontSize: "0.85rem", fontWeight: 600,
            background: "none", color: activeTab === "refund-requests" ? "#dc2626" : "var(--color-text-muted)",
            borderBottom: activeTab === "refund-requests" ? "2px solid #dc2626" : "2px solid transparent",
            marginBottom: -2, position: "relative",
          }}
        >
          Refund Requests
          {pendingRefundCount > 0 && (
            <span style={{
              position: "absolute", top: 2, right: -2, background: "#ef4444", color: "white",
              fontSize: "0.65rem", fontWeight: 700, borderRadius: 10, padding: "1px 6px", minWidth: 16, textAlign: "center",
            }}>
              {pendingRefundCount}
            </span>
          )}
        </button>
      </div>

      {/* #8: Download status filter (Print Queue tab) */}
      {activeTab === "print-queue" && (
        <div style={{ display: "flex", gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
          {(["all", "not-downloaded", "downloaded"] as const).map(f => (
            <button key={f} type="button"
              className={downloadFilter === f ? "btn btn-sm" : "btn-outline btn-sm"}
              onClick={() => setDownloadFilter(f)}
              style={{ textTransform: "capitalize", borderRadius: "var(--radius-md)", fontSize: "0.8rem" }}>
              {f === "all" ? "All" : f === "downloaded" ? "Downloaded" : "Not Downloaded"}
            </button>
          ))}
        </div>
      )}

      {/* Print Queue Progress Bar */}
      {activeTab === "print-queue" && printQueue.length > 0 && (
        <div style={{
          display: "flex", gap: "var(--space-3)", marginBottom: "var(--space-4)",
          padding: "12px 16px", background: "rgba(255,255,255,0.5)", borderRadius: "var(--radius-md)",
          border: "1px solid var(--glass-border, #e5e7eb)",
        }}>
          <span style={{ fontSize: "0.82rem", color: "#f59e0b", fontWeight: 600 }}>{processingCount} Processing</span>
          <span style={{ fontSize: "0.82rem", color: "#8b5cf6", fontWeight: 600 }}>{submittedCount} Submitted</span>
          <span style={{ fontSize: "0.82rem", color: "#06b6d4", fontWeight: 600 }}>{printingCount} Printing</span>
          <div style={{ flex: 1, height: 8, borderRadius: 4, background: "#e5e7eb", overflow: "hidden", alignSelf: "center" }}>
            {printQueue.length > 0 && (
              <div style={{
                display: "flex", height: "100%",
              }}>
                <div style={{ width: `${(processingCount / printQueue.length) * 100}%`, background: "#f59e0b" }} />
                <div style={{ width: `${(submittedCount / printQueue.length) * 100}%`, background: "#8b5cf6" }} />
                <div style={{ width: `${(printingCount / printQueue.length) * 100}%`, background: "#06b6d4" }} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Filters (only for All Orders tab) */}
      {activeTab === "orders" && (
        <div style={{
          display: "flex", gap: "var(--space-2)", marginBottom: "var(--space-4)", flexWrap: "wrap",
          padding: "var(--space-2)", background: "rgba(255,255,255,0.3)", borderRadius: "var(--radius-lg)",
          backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)",
        }}>
          {["all", ...STATUSES].map((f) => (
            <button
              key={f}
              type="button"
              className={filter === f ? "btn btn-sm" : "btn-outline btn-sm"}
              onClick={() => setFilter(f)}
              style={{ textTransform: "capitalize", borderRadius: "var(--radius-md)" }}
            >
              {f.replace(/_/g, " ")}
            </button>
          ))}
        </div>
      )}

      {/* Batch action bar */}
      {selectedIds.size > 0 && (
        <div style={{
          display: "flex", alignItems: "center", gap: "var(--space-3)", padding: "10px 16px",
          marginBottom: "var(--space-3)", background: "var(--color-primary)", borderRadius: "var(--radius-md)",
          color: "white", fontSize: "0.85rem", flexWrap: "wrap" as const,
        }}>
          <strong>{selectedIds.size} selected</strong>
          <select value={batchStatus} onChange={(e) => setBatchStatus(e.target.value)}
            style={{ padding: "4px 8px", borderRadius: 4, border: "1px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.15)", color: "white", fontSize: "0.8rem" }}>
            <option value="">Order status...</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
          </select>
          <select value={batchFulfillment} onChange={(e) => setBatchFulfillment(e.target.value)}
            style={{ padding: "4px 8px", borderRadius: 4, border: "1px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.15)", color: "white", fontSize: "0.8rem" }}>
            <option value="">Fulfillment...</option>
            {FULFILLMENT_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
          </select>
          <button type="button" onClick={batchUpdate}
            disabled={!batchStatus && !batchFulfillment}
            style={{ padding: "4px 12px", borderRadius: 4, border: "1px solid white", background: "white", color: "var(--color-primary)", fontWeight: 600, cursor: "pointer", fontSize: "0.8rem" }}>
            Apply
          </button>
          {/* #6: DPI selector */}
          <select value={exportDpi} onChange={(e) => setExportDpi(Number(e.target.value))}
            style={{ padding: "4px 8px", borderRadius: 4, border: "1px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.15)", color: "white", fontSize: "0.8rem" }}>
            <option value={150}>150 DPI</option>
            <option value={300}>300 DPI</option>
            <option value={600}>600 DPI</option>
          </select>
          {/* #1: ZIP bundle download */}
          <button type="button" onClick={downloadBatchPrintFiles} disabled={downloadingZip}
            style={{ padding: "4px 12px", borderRadius: 4, border: "1px solid rgba(255,255,255,0.5)", background: "rgba(255,255,255,0.15)", color: "white", fontWeight: 600, cursor: "pointer", fontSize: "0.8rem", opacity: downloadingZip ? 0.6 : 1 }}>
            {downloadingZip ? "Bundling ZIP..." : `Download ZIP (${selectedIds.size})`}
          </button>
          <button type="button" onClick={() => setSelectedIds(new Set())}
            style={{ marginLeft: "auto", background: "none", border: "none", color: "rgba(255,255,255,0.8)", cursor: "pointer", fontSize: "0.8rem" }}>
            Clear
          </button>
        </div>
      )}

      {/* Table (Orders / Print Queue) */}
      {activeTab !== "ai-purchases" && (loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
          <div className="spinner" />
        </div>
      ) : displayedOrders.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__icon">{activeTab === "print-queue" ? "🖨️" : "📦"}</div>
          <h3 className="empty-state__title">
            {activeTab === "print-queue" ? "Print queue is empty" : `No orders ${filter !== "all" ? `(${filter})` : ""}`}
          </h3>
        </div>
      ) : (
        <div className="card" style={{ overflowX: "auto", WebkitOverflowScrolling: "touch", maxWidth: "100%" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
                <th style={{ width: 36, padding: "10px 6px", textAlign: "center" }}>
                  <input type="checkbox" checked={selectedIds.size === displayedOrders.length && displayedOrders.length > 0} onChange={toggleSelectAll} />
                </th>
                <th style={{ padding: "10px 12px", textAlign: "left", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Order</th>
                <th style={{ padding: "10px 12px", textAlign: "right", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Total</th>
                <th style={{ padding: "10px 12px", textAlign: "center", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Status</th>
                <th style={{ padding: "10px 12px", textAlign: "center", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Fulfillment</th>
                <th style={{ padding: "10px 12px", textAlign: "left", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Date</th>
                <th style={{ padding: "10px 12px", textAlign: "right", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Quick Actions</th>
              </tr>
            </thead>
            <tbody>
              {displayedOrders.map((o) => (
                <tr key={o.id} style={{ borderBottom: "1px solid #f3f4f6", cursor: "pointer", transition: "background 0.15s" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "rgba(99,102,241,0.04)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = ""; }}
                  onClick={(e) => {
                    const tag = (e.target as HTMLElement).tagName.toLowerCase();
                    if (tag === "input" || tag === "button" || (e.target as HTMLElement).closest("button")) return;
                    openDetailModal(o);
                  }}
                >
                  <td style={{ padding: "10px 6px", textAlign: "center" }} onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" checked={selectedIds.has(o.id)} onChange={() => toggleSelect(o.id)} />
                  </td>
                  <td style={{ padding: "10px 12px" }}>
                    <div style={{ fontWeight: 700, fontFamily: "var(--font-mono, monospace)", fontSize: "0.82rem", color: "#111", display: "flex", alignItems: "center", gap: 6 }}>
                      {o.order_ref}
                      {o.refund_request_id && (
                        <span title={`Refund request: ${o.refund_request_status}`} style={{ fontSize: "0.7rem", background: "#fef3c7", color: "#d97706", padding: "1px 6px", borderRadius: 8, fontWeight: 600, fontFamily: "sans-serif" }}>⚠ Refund</span>
                      )}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#9ca3af", marginTop: 2, display: "flex", alignItems: "center", gap: 5, maxWidth: 220 }}>
                      {o.tshirt_color && (
                        <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%", background: o.tshirt_color, border: "1px solid #d1d5db", flexShrink: 0 }} title={o.tshirt_color} />
                      )}
                      <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{o.product_name || "\u2014"}</span>
                      {o.design_image_url_back && <span style={{ fontSize: "0.68rem", background: "#ede9fe", color: "#7c3aed", borderRadius: 3, padding: "1px 4px", flexShrink: 0 }}>F+B</span>}
                    </div>
                  </td>
                  <td style={{ padding: "10px 12px", fontWeight: 600, textAlign: "right", fontSize: "0.88rem" }}>R{(o.subtotal || 0).toFixed(2)}</td>
                  <td style={{ padding: "10px 12px", textAlign: "center" }}>
                    <span className={statusClass(o.status)} style={{ fontSize: "0.75rem", whiteSpace: "nowrap" }}>{o.status.replace(/_/g, " ")}</span>
                  </td>
                  <td style={{ padding: "10px 12px", textAlign: "center" }}>
                    <span className={fulfillmentClass(o.fulfillment_status)} style={{ fontSize: "0.75rem", whiteSpace: "nowrap" }}>{o.fulfillment_status.replace(/_/g, " ")}</span>
                  </td>
                  <td style={{ padding: "10px 12px", fontSize: "0.8rem", color: "#6b7280" }}>
                    {new Date(o.created_at).toLocaleDateString("en-ZA")}
                  </td>
                  <td style={{ padding: "10px 12px", textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", alignItems: "center" }}>
                      <button type="button" onClick={() => openDetailModal(o)}
                        style={{ padding: "4px 10px", fontSize: "0.75rem", fontWeight: 600, background: "#f3f4f6", color: "#374151", border: "1px solid #e5e7eb", borderRadius: 5, cursor: "pointer", whiteSpace: "nowrap" }}>
                        Manage
                      </button>
                      <button type="button" onClick={() => downloadAllForOrder(o)} disabled={downloadingZip || !o.design_image_url}
                        style={{ padding: "4px 10px", fontSize: "0.75rem", fontWeight: 600, background: "var(--color-primary, #6366f1)", color: "#fff", border: "none", borderRadius: 5, cursor: (downloadingZip || !o.design_image_url) ? "not-allowed" : "pointer", whiteSpace: "nowrap", opacity: (downloadingZip || !o.design_image_url) ? 0.4 : 1 }}>
                        {downloadingZip ? "..." : "Print"}
                      </button>
                      <button type="button" onClick={() => { setPreviewOrder(o); setPreviewSide("front"); }}
                        style={{ padding: "4px 10px", fontSize: "0.75rem", background: "transparent", color: "var(--color-text-muted, #6b7280)", border: "1px solid var(--glass-border, #d1d5db)", borderRadius: 5, cursor: "pointer", whiteSpace: "nowrap" }}>
                        Preview
                      </button>
                      {o.status === "pending_payment" && (
                        <button type="button" onClick={() => { if (confirm("Cancel this abandoned order?")) updateStatus(o.id, "cancelled", "cancelled"); }}
                          style={{ padding: "4px 10px", fontSize: "0.75rem", fontWeight: 600, background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", borderRadius: 5, cursor: "pointer", whiteSpace: "nowrap" }}>
                          Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      ))}

      {/* Order Detail Modal */}
      {detailOrder && (
        <div style={{ position: "fixed", inset: 0, zIndex: 400, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 200 }} onClick={() => setDetailOrder(null)} />
          <div style={{
            position: "relative", background: "#ffffff", borderRadius: 14, padding: 0,
            maxWidth: 800, width: "95%", maxHeight: "90vh", overflow: "auto",
            boxShadow: "0 20px 60px rgba(0,0,0,0.25)", zIndex: 300,
          }}>
            {/* Header */}
            <div style={{ padding: "20px 28px", borderBottom: "1px solid #e5e7eb", display: "flex", alignItems: "center", justifyContent: "space-between", position: "sticky", top: 0, background: "#fff", zIndex: 10, borderRadius: "14px 14px 0 0" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 700, fontFamily: "var(--font-mono, monospace)", color: "#111" }}>{detailOrder.order_ref}</h2>
                <span className={statusClass(detailOrder.status)} style={{ fontSize: "0.78rem" }}>{detailOrder.status.replace(/_/g, " ")}</span>
                <span className={fulfillmentClass(detailOrder.fulfillment_status)} style={{ fontSize: "0.78rem" }}>{detailOrder.fulfillment_status.replace(/_/g, " ")}</span>
              </div>
              <button type="button" onClick={() => setDetailOrder(null)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.4rem", color: "#888", padding: "4px 8px", lineHeight: 1 }}>X</button>
            </div>

            <div style={{ padding: "24px 28px", display: "flex", flexDirection: "column", gap: 24 }}>
              {/* Refund request banner */}
              {detailOrder.refund_request_id && (
                <div style={{
                  padding: "12px 16px", borderRadius: 10, display: "flex", alignItems: "center", gap: 12,
                  background: "#fef3c7", border: "1px solid #fcd34d",
                }}>
                  <span style={{ fontSize: "1.2rem" }}>⚠️</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.85rem", color: "#92400e" }}>
                      Buyer submitted a refund request ({detailOrder.refund_request_status})
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#a16207", marginTop: 2 }}>
                      {detailOrder.refund_request_reason?.slice(0, 120)}{(detailOrder.refund_request_reason?.length || 0) > 120 ? "..." : ""}
                      {detailOrder.refund_request_date && ` — ${new Date(detailOrder.refund_request_date).toLocaleDateString("en-ZA")}`}
                    </div>
                  </div>
                  <button type="button" onClick={() => { setActiveTab("refund-requests"); setDetailOrder(null); }}
                    style={{ padding: "6px 12px", borderRadius: 6, border: "1px solid #d97706", background: "white", color: "#d97706", fontWeight: 600, fontSize: "0.78rem", cursor: "pointer", whiteSpace: "nowrap" }}>
                    View Request
                  </button>
                </div>
              )}

              {/* Two-column grid: Order Info + Financial */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
                {/* Left: Order Info */}
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <h4 style={{ margin: 0, fontSize: "0.82rem", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.05em" }}>Order Info</h4>
                  <div style={{ fontSize: "0.88rem", display: "flex", flexDirection: "column", gap: 8 }}>
                    <div>
                      <div style={{ fontSize: "0.75rem", color: "#9ca3af", marginBottom: 2 }}>Customer</div>
                      <div style={{ fontWeight: 600 }}>{detailOrder.buyer_name || "N/A"}</div>
                      <div style={{ fontSize: "0.82rem", color: "#6b7280" }}>{detailOrder.buyer_email}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: "0.75rem", color: "#9ca3af", marginBottom: 2 }}>Shipping Address</div>
                      <div style={{ fontSize: "0.85rem" }}>{detailOrder.shipping_address || "N/A"}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: "0.75rem", color: "#9ca3af", marginBottom: 2 }}>Product</div>
                      <div style={{ fontWeight: 600 }}>{detailOrder.product_name || "N/A"}</div>
                    </div>
                    <div style={{ display: "flex", gap: 16 }}>
                      <div>
                        <div style={{ fontSize: "0.75rem", color: "#9ca3af", marginBottom: 2 }}>Color</div>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ display: "inline-block", width: 16, height: 16, borderRadius: 3, background: detailOrder.tshirt_color || "#fff", border: "1px solid #d1d5db" }} />
                          <span style={{ fontSize: "0.85rem" }}>{detailOrder.tshirt_color || "N/A"}</span>
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: "0.75rem", color: "#9ca3af", marginBottom: 2 }}>Size</div>
                        <div style={{ fontWeight: 600 }}>{detailOrder.tshirt_size || "N/A"}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: "0.75rem", color: "#9ca3af", marginBottom: 2 }}>Quantity</div>
                        <div style={{ fontWeight: 600 }}>{detailOrder.quantity}</div>
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: "0.75rem", color: "#9ca3af", marginBottom: 2 }}>Seller</div>
                      <div style={{ fontSize: "0.85rem" }}>{detailOrder.seller_name || detailOrder.store_slug || "N/A"}</div>
                    </div>
                  </div>
                </div>

                {/* Right: Financial */}
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <h4 style={{ margin: 0, fontSize: "0.82rem", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.05em" }}>Financial</h4>
                  <div style={{ background: "#f9fafb", borderRadius: 8, padding: 16, display: "flex", flexDirection: "column", gap: 10, fontSize: "0.88rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#6b7280" }}>Product Price</span>
                      <span>R{((detailOrder.subtotal || 0) - (detailOrder.platform_fee || 0) - (detailOrder.seller_amount || 0) > 0 ? (detailOrder.subtotal - detailOrder.platform_fee - detailOrder.seller_amount) : 0).toFixed(2)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#6b7280" }}>Platform Fee</span>
                      <span>R{(detailOrder.platform_fee || 0).toFixed(2)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#6b7280" }}>Seller Earnings</span>
                      <span>R{(detailOrder.seller_amount || 0).toFixed(2)}</span>
                    </div>
                    <div style={{ height: 1, background: "#e5e7eb" }} />
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "1rem" }}>
                      <span>Total Paid</span>
                      <span>R{(detailOrder.subtotal || 0).toFixed(2)}</span>
                    </div>
                  </div>
                  {/* Tracking info */}
                  {detailOrder.tracking_number && (
                    <div style={{ background: "#f0fdf4", borderRadius: 8, padding: 12 }}>
                      <div style={{ fontSize: "0.75rem", color: "#9ca3af", marginBottom: 4 }}>Tracking</div>
                      <div style={{ fontSize: "0.85rem", fontWeight: 600 }}>{detailOrder.courier || "Courier"}: {detailOrder.tracking_number}</div>
                    </div>
                  )}
                  {/* Partner info */}
                  {assignedPartners[detailOrder.id] && (
                    <div style={{ background: "#f5f3ff", borderRadius: 8, padding: 12 }}>
                      <div style={{ fontSize: "0.75rem", color: "#9ca3af", marginBottom: 4 }}>Print Partner</div>
                      <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#8b5cf6" }}>{assignedPartners[detailOrder.id]}</div>
                    </div>
                  )}
                </div>
              </div>

              {/* Product Preview */}
              <div>
                <h4 style={{ margin: "0 0 12px", fontSize: "0.82rem", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.05em" }}>Product Preview</h4>
                <div style={{ display: "flex", gap: 16, justifyContent: "center", flexWrap: "wrap" }}>
                  {(detailOrder.mockup_image_url_front || detailOrder.design_image_url) && (
                    <div style={{ textAlign: "center", flex: "0 1 260px" }}>
                      <div style={{ fontSize: "0.75rem", fontWeight: 600, marginBottom: 6, color: "#374151" }}>Front</div>
                      <div style={{ background: "#f9fafb", borderRadius: 8, border: "1px solid #e5e7eb", padding: 12, display: "flex", alignItems: "center", justifyContent: "center", minHeight: 180 }}>
                        <img src={detailOrder.mockup_image_url_front || detailOrder.design_image_url || ""} alt="Front"
                          style={{ maxWidth: "100%", maxHeight: 200, objectFit: "contain", borderRadius: 4 }}
                          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                      </div>
                    </div>
                  )}
                  {(detailOrder.mockup_image_url_back || detailOrder.design_image_url_back) && (
                    <div style={{ textAlign: "center", flex: "0 1 260px" }}>
                      <div style={{ fontSize: "0.75rem", fontWeight: 600, marginBottom: 6, color: "#374151" }}>Back</div>
                      <div style={{ background: "#f9fafb", borderRadius: 8, border: "1px solid #e5e7eb", padding: 12, display: "flex", alignItems: "center", justifyContent: "center", minHeight: 180 }}>
                        <img src={detailOrder.mockup_image_url_back || detailOrder.design_image_url_back || ""} alt="Back"
                          style={{ maxWidth: "100%", maxHeight: 200, objectFit: "contain", borderRadius: 4 }}
                          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                      </div>
                    </div>
                  )}
                  {!detailOrder.mockup_image_url_front && !detailOrder.design_image_url && !detailOrder.mockup_image_url_back && !detailOrder.design_image_url_back && (
                    <div style={{ color: "#9ca3af", fontSize: "0.85rem", padding: "24px 0" }}>No preview images available</div>
                  )}
                </div>
              </div>

              {/* Actions Section */}
              <div>
                <h4 style={{ margin: "0 0 16px", fontSize: "0.82rem", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.05em" }}>Actions</h4>
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  {/* Status dropdowns row */}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                    <div>
                      <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: 6, color: "#374151" }}>Payment Status</label>
                      <div style={{ display: "flex", gap: 8 }}>
                        <select value={detailPaymentStatus} onChange={(e) => setDetailPaymentStatus(e.target.value)}
                          style={{ flex: 1, padding: "8px 12px", borderRadius: 6, border: "1px solid #d1d5db", fontSize: "0.85rem", cursor: "pointer" }}>
                          {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
                        </select>
                        <button type="button" onClick={() => { updateStatus(detailOrder.id, detailPaymentStatus, detailOrder.fulfillment_status); }}
                          disabled={detailPaymentStatus === detailOrder.status}
                          style={{ padding: "8px 16px", borderRadius: 6, border: "none", background: detailPaymentStatus !== detailOrder.status ? "var(--color-primary, #6366f1)" : "#e5e7eb", color: detailPaymentStatus !== detailOrder.status ? "#fff" : "#9ca3af", fontWeight: 600, fontSize: "0.82rem", cursor: detailPaymentStatus !== detailOrder.status ? "pointer" : "default" }}>
                          Save
                        </button>
                      </div>
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: 6, color: "#374151" }}>Production Status</label>
                      <div style={{ display: "flex", gap: 8 }}>
                        <select value={detailFulfillmentStatus} onChange={(e) => setDetailFulfillmentStatus(e.target.value)}
                          style={{ flex: 1, padding: "8px 12px", borderRadius: 6, border: "1px solid #d1d5db", fontSize: "0.85rem", cursor: "pointer" }}>
                          {FULFILLMENT_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
                        </select>
                        <button type="button" onClick={() => {
                          if (detailFulfillmentStatus === "shipped") {
                            setDetailTrackingOpen(true);
                          } else {
                            updateStatus(detailOrder.id, detailOrder.status, detailFulfillmentStatus);
                          }
                        }}
                          disabled={detailFulfillmentStatus === detailOrder.fulfillment_status}
                          style={{ padding: "8px 16px", borderRadius: 6, border: "none", background: detailFulfillmentStatus !== detailOrder.fulfillment_status ? "var(--color-primary, #6366f1)" : "#e5e7eb", color: detailFulfillmentStatus !== detailOrder.fulfillment_status ? "#fff" : "#9ca3af", fontWeight: 600, fontSize: "0.82rem", cursor: detailFulfillmentStatus !== detailOrder.fulfillment_status ? "pointer" : "default" }}>
                          Save
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Inline tracking form (shown when needed) */}
                  {detailTrackingOpen && (
                    <div style={{ padding: 16, background: "#f9fafb", borderRadius: 8, border: "1px solid #e5e7eb", display: "flex", flexDirection: "column", gap: 10 }}>
                      <div style={{ fontSize: "0.85rem", fontWeight: 600 }}>Add Tracking Details</div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                        <input type="text" value={detailCourier} onChange={(e) => setDetailCourier(e.target.value)} placeholder="Courier (e.g. The Courier Guy)"
                          style={{ padding: "8px 12px", borderRadius: 6, border: "1px solid #d1d5db", fontSize: "0.85rem" }} />
                        <input type="text" value={detailTrackingNumber} onChange={(e) => setDetailTrackingNumber(e.target.value)} placeholder="Tracking number"
                          style={{ padding: "8px 12px", borderRadius: 6, border: "1px solid #d1d5db", fontSize: "0.85rem" }} />
                      </div>
                      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                        <button type="button" onClick={() => setDetailTrackingOpen(false)}
                          style={{ padding: "6px 14px", borderRadius: 6, border: "1px solid #d1d5db", background: "#fff", fontSize: "0.82rem", cursor: "pointer" }}>Cancel</button>
                        <button type="button" onClick={() => {
                          updateStatus(detailOrder.id, detailOrder.status, "shipped", {
                            trackingNumber: detailTrackingNumber || undefined,
                            courier: detailCourier || undefined,
                          });
                          setDetailTrackingOpen(false);
                        }}
                          style={{ padding: "6px 14px", borderRadius: 6, border: "none", background: "var(--color-primary, #6366f1)", color: "#fff", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                          Save Tracking
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Action buttons grid */}
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    {!assignedPartners[detailOrder.id] ? (
                      <button type="button" onClick={() => { loadPartners(inferProductType(detailOrder.product_name)); setAssigningOrderId(detailOrder.id); }}
                        style={{ padding: "8px 16px", borderRadius: 6, border: "1px solid #c4b5fd", background: "#f5f3ff", color: "#7c3aed", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                        Assign Print Partner
                      </button>
                    ) : (
                      <button type="button" onClick={() => { loadPartners(inferProductType(detailOrder.product_name)); setAssigningOrderId(detailOrder.id); }}
                        style={{ padding: "8px 16px", borderRadius: 6, border: "1px solid #c4b5fd", background: "#f5f3ff", color: "#7c3aed", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                        Reassign Partner
                      </button>
                    )}
                    {!detailTrackingOpen && (
                      <button type="button" onClick={() => setDetailTrackingOpen(true)}
                        style={{ padding: "8px 16px", borderRadius: 6, border: "1px solid #d1d5db", background: "#fff", color: "#374151", fontSize: "0.82rem", cursor: "pointer" }}>
                        Add Tracking
                      </button>
                    )}
                    <button type="button" onClick={() => loadNotes(detailOrder.id)}
                      style={{ padding: "8px 16px", borderRadius: 6, border: "1px solid #d1d5db", background: "#fff", color: "#374151", fontSize: "0.82rem", cursor: "pointer" }}>
                      Add Note
                    </button>
                    <button type="button" onClick={() => loadTimeline(detailOrder.id)}
                      style={{ padding: "8px 16px", borderRadius: 6, border: "1px solid #d1d5db", background: "#fff", color: "#374151", fontSize: "0.82rem", cursor: "pointer" }}>
                      View Timeline
                    </button>
                    <button type="button" onClick={() => setPreviewOrder(detailOrder)}
                      style={{ padding: "8px 16px", borderRadius: 6, border: "1px solid #10b981", background: "#ecfdf5", color: "#059669", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                      Download Print Files
                    </button>
                    {["paid", "completed", "shipped", "delivered"].includes(detailOrder.status) && detailOrder.status !== "refunded" && (
                      <button type="button" onClick={() => { setRefundOrderId(detailOrder.id); setRefundReason(""); }}
                        style={{ padding: "8px 16px", borderRadius: 6, border: "1px solid #fca5a5", background: "#fef2f2", color: "#dc2626", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                        Refund
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Partner assignment modal (shown when assigning from dropdown) */}
      {assigningOrderId && (
        <Modal title="Assign Print Partner" onClose={() => setAssigningOrderId(null)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <p style={{ fontSize: "0.82rem", color: "#6b7280", margin: "0 0 4px" }}>
              Select a partner to handle this order's printing. Partners with signed contracts and set prices are shown first.
            </p>
            {partners.length === 0 ? (
              <div style={{ padding: 20, textAlign: "center" }}>
                <p style={{ color: "#6b7280", fontSize: "0.85rem", marginBottom: 8 }}>No active partners with signed contracts available.</p>
                <p style={{ color: "#9ca3af", fontSize: "0.78rem" }}>Create a partner in the Partners page and have them sign their contract first.</p>
              </div>
            ) : partners.map((p) => (
              <button key={p.id} type="button" onClick={() => assignToPartner(assigningOrderId, p.id)}
                style={{
                  padding: "12px 16px", border: "1px solid #e5e7eb", borderRadius: 10, background: "#fff",
                  cursor: "pointer", textAlign: "left", fontSize: "0.85rem", transition: "all 0.1s",
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                }}
                onMouseOver={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "#a5b4fc"; (e.currentTarget as HTMLElement).style.background = "#eef2ff"; }}
                onMouseOut={(e) => { (e.currentTarget as HTMLElement).style.borderColor = "#e5e7eb"; (e.currentTarget as HTMLElement).style.background = "#fff"; }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>{p.name}{p.company_name ? ` — ${p.company_name}` : ""}</div>
                  <div style={{ fontSize: "0.78rem", color: "#6b7280", marginTop: 2 }}>
                    {p.contractSigned ? "✓ Contract signed" : "⚠ No contract"}
                  </div>
                </div>
                {p.priceZar != null && (
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 700, color: "#059669", fontSize: "0.92rem" }}>R{p.priceZar.toFixed(2)}</div>
                    <div style={{ fontSize: "0.72rem", color: "#9ca3af" }}>per unit</div>
                  </div>
                )}
                {p.priceZar == null && (
                  <div style={{ fontSize: "0.78rem", color: "#d97706", fontStyle: "italic" }}>No price set</div>
                )}
              </button>
            ))}
          </div>
        </Modal>
      )}

      {/* Refund Requests Tab */}
      {activeTab === "refund-requests" && (
        <div>
          {/* Stats */}
          {(() => {
            const counts = { pending: 0, approved: 0, rejected: 0, refunded: 0 };
            for (const r of refundRequests) counts[r.status as keyof typeof counts] = (counts[r.status as keyof typeof counts] || 0) + 1;
            // When filtered, show all-status counts from a separate source is ideal but we show what we have
            return (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 12, marginBottom: 16 }}>
                {[
                  { label: "Pending", value: counts.pending, color: "#f59e0b", bg: "#fef3c7" },
                  { label: "Approved", value: counts.approved, color: "#3b82f6", bg: "#dbeafe" },
                  { label: "Rejected", value: counts.rejected, color: "#6b7280", bg: "#f3f4f6" },
                  { label: "Refunded", value: counts.refunded, color: "#10b981", bg: "#ecfdf5" },
                ].map((s) => (
                  <div key={s.label} style={{ padding: 16, borderRadius: 10, background: s.bg, textAlign: "center" }}>
                    <div style={{ fontSize: "1.4rem", fontWeight: 700, color: s.color }}>{s.value}</div>
                    <div style={{ fontSize: "0.78rem", color: s.color, fontWeight: 600 }}>{s.label}</div>
                  </div>
                ))}
              </div>
            );
          })()}

          {/* Filter */}
          <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
            {["all", "pending", "approved", "rejected", "refunded"].map((f) => (
              <button key={f} type="button"
                onClick={() => setRefundFilter(f)}
                className={refundFilter === f ? "btn btn-sm" : "btn-outline btn-sm"}
                style={{ textTransform: "capitalize", borderRadius: 20, fontSize: "0.8rem" }}>
                {f === "all" ? "All" : f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>

          {refundRequestsLoading ? (
            <div style={{ display: "flex", justifyContent: "center", padding: 40 }}><div className="spinner" /></div>
          ) : refundRequests.length === 0 ? (
            <div className="card" style={{ padding: 40, textAlign: "center" }}>
              <div style={{ fontSize: "2rem", marginBottom: 8 }}>✅</div>
              <div style={{ color: "var(--color-text-muted)", fontSize: "0.9rem" }}>No refund requests{refundFilter !== "all" ? ` with status "${refundFilter}"` : ""}.</div>
            </div>
          ) : (
            <div className="card" style={{ overflow: "auto" }}>
              <table className="order-table" style={{ fontSize: "0.82rem" }}>
                <thead>
                  <tr>
                    <th>Order Ref</th>
                    <th>Buyer</th>
                    <th>Reason</th>
                    <th>Photos</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {refundRequests.map((r) => {
                    const images = (() => { try { return JSON.parse(r.image_urls || "[]"); } catch { return []; } })() as string[];
                    const statusColors: Record<string, { bg: string; color: string }> = {
                      pending: { bg: "#fef3c7", color: "#d97706" },
                      approved: { bg: "#dbeafe", color: "#2563eb" },
                      rejected: { bg: "#f3f4f6", color: "#6b7280" },
                      refunded: { bg: "#ecfdf5", color: "#059669" },
                    };
                    const sc = statusColors[r.status] || statusColors.pending;
                    return (
                      <>
                        <tr key={r.id}>
                          <td style={{ fontFamily: "monospace", fontWeight: 600 }}>{r.order_ref}</td>
                          <td>
                            <div style={{ fontWeight: 600, fontSize: "0.82rem" }}>{r.buyer_name || "N/A"}</div>
                            <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>{r.buyer_email}</div>
                            {r.buyer_phone && <div style={{ fontSize: "0.75rem", color: "#059669" }}>📞 {r.buyer_phone}</div>}
                          </td>
                          <td style={{ maxWidth: 200 }}>
                            <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.reason}</div>
                          </td>
                          <td>{images.length > 0 ? `📷 ${images.length}` : "—"}</td>
                          <td>
                            <span style={{ padding: "3px 10px", borderRadius: 12, fontSize: "0.75rem", fontWeight: 600, background: sc.bg, color: sc.color }}>
                              {r.status}
                            </span>
                          </td>
                          <td style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                            {new Date(r.created_at).toLocaleDateString("en-ZA")}
                          </td>
                          <td>
                            <div style={{ display: "flex", gap: 6 }}>
                              <button type="button" className="btn-outline" style={{ fontSize: "0.72rem", padding: "3px 8px" }}
                                onClick={() => setExpandedRefundId(expandedRefundId === r.id ? null : r.id)}>
                                {expandedRefundId === r.id ? "Hide" : "View"}
                              </button>
                              {r.status === "pending" && (
                                <>
                                  <button type="button" style={{ fontSize: "0.72rem", padding: "3px 8px", borderRadius: 6, border: "none", background: "#10b981", color: "white", fontWeight: 600, cursor: "pointer" }}
                                    disabled={processingRefundId === r.id}
                                    onClick={() => processRefundRequest(r.id, "approve")}>
                                    {processingRefundId === r.id ? "..." : "Approve & Refund"}
                                  </button>
                                  <button type="button" style={{ fontSize: "0.72rem", padding: "3px 8px", borderRadius: 6, border: "1px solid #d1d5db", background: "white", color: "#6b7280", cursor: "pointer" }}
                                    onClick={() => { setRejectingRefundId(r.id); setRejectNotes(""); }}>
                                    Reject
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                        {/* Expanded detail row */}
                        {expandedRefundId === r.id && (
                          <tr key={`${r.id}-detail`}>
                            <td colSpan={7} style={{ background: "#f9fafb", padding: 20 }}>
                              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                                <div>
                                  <h4 style={{ margin: "0 0 8px", fontSize: "0.85rem", fontWeight: 700 }}>Refund Reason</h4>
                                  <p style={{ margin: 0, fontSize: "0.85rem", lineHeight: 1.6, color: "#374151" }}>{r.reason}</p>
                                  {r.admin_notes && (
                                    <div style={{ marginTop: 12 }}>
                                      <h4 style={{ margin: "0 0 4px", fontSize: "0.82rem", fontWeight: 700, color: "#6b7280" }}>Admin Notes</h4>
                                      <p style={{ margin: 0, fontSize: "0.82rem", color: "#6b7280" }}>{r.admin_notes}</p>
                                    </div>
                                  )}
                                </div>
                                <div>
                                  {r.buyer_phone && (
                                    <div style={{ marginBottom: 12 }}>
                                      <h4 style={{ margin: "0 0 4px", fontSize: "0.85rem", fontWeight: 700 }}>Contact Phone</h4>
                                      <a href={`tel:${r.buyer_phone}`} style={{ fontSize: "0.88rem", color: "#059669", fontWeight: 600, textDecoration: "none" }}>📞 {r.buyer_phone}</a>
                                    </div>
                                  )}
                                  <h4 style={{ margin: "0 0 8px", fontSize: "0.85rem", fontWeight: 700 }}>Banking Details</h4>
                                  <div style={{ fontSize: "0.82rem", lineHeight: 1.8, color: "#374151" }}>
                                    {r.bank_name && <div><strong>Bank:</strong> {r.bank_name}</div>}
                                    {r.account_holder && <div><strong>Holder:</strong> {r.account_holder}</div>}
                                    {r.account_number && <div><strong>Account:</strong> {r.account_number}</div>}
                                    {r.branch_code && <div><strong>Branch:</strong> {r.branch_code}</div>}
                                  </div>
                                  {images.length > 0 && (
                                    <div style={{ marginTop: 12 }}>
                                      <h4 style={{ margin: "0 0 8px", fontSize: "0.82rem", fontWeight: 700 }}>Photo Evidence</h4>
                                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                        {images.map((url: string, i: number) => (
                                          <a key={i} href={url} target="_blank" rel="noopener noreferrer">
                                            <img src={url} alt={`Evidence ${i + 1}`}
                                              style={{ width: 80, height: 80, objectFit: "cover", borderRadius: 8, border: "1px solid #e5e7eb" }} />
                                          </a>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                        {/* Inline reject form */}
                        {rejectingRefundId === r.id && (
                          <tr key={`${r.id}-reject`}>
                            <td colSpan={7} style={{ background: "#fef2f2", padding: 16 }}>
                              <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                                <div style={{ flex: 1 }}>
                                  <label style={{ fontSize: "0.82rem", fontWeight: 600, display: "block", marginBottom: 4 }}>Rejection reason</label>
                                  <input type="text" value={rejectNotes} onChange={(e) => setRejectNotes(e.target.value)}
                                    placeholder="Reason for rejecting this refund request..."
                                    style={{ width: "100%", padding: "8px 12px", borderRadius: 6, border: "1px solid #fca5a5", fontSize: "0.85rem" }} />
                                </div>
                                <button type="button" onClick={() => setRejectingRefundId(null)}
                                  style={{ padding: "8px 14px", borderRadius: 6, border: "1px solid #d1d5db", background: "white", fontSize: "0.82rem", cursor: "pointer" }}>
                                  Cancel
                                </button>
                                <button type="button" onClick={() => processRefundRequest(r.id, "reject", rejectNotes)}
                                  disabled={!rejectNotes.trim() || processingRefundId === r.id}
                                  style={{ padding: "8px 14px", borderRadius: 6, border: "none", background: "#ef4444", color: "white", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                                  {processingRefundId === r.id ? "..." : "Reject"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* AI Purchases Tab */}
      {activeTab === "ai-purchases" && (
        <div>
          {/* Stats cards */}
          {aiPurchaseStats && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginBottom: 16 }}>
              {[
                { label: "Total Revenue", value: `R${aiPurchaseStats.totalRevenue.toFixed(2)}`, color: "#10b981" },
                { label: "Credits Sold", value: String(aiPurchaseStats.totalCreditsSold), color: "#8b5cf6" },
                { label: "Paid", value: String(aiPurchaseStats.paidCount), color: "#10b981" },
                { label: "Pending", value: String(aiPurchaseStats.pendingCount), color: "#f59e0b" },
                { label: "Failed", value: String(aiPurchaseStats.failedCount), color: "#ef4444" },
              ].map((s) => (
                <div key={s.label} className="card" style={{ padding: 16, textAlign: "center" }}>
                  <div style={{ fontSize: "1.3rem", fontWeight: 700, color: s.color }}>{s.value}</div>
                  <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginTop: 4 }}>{s.label}</div>
                </div>
              ))}
            </div>
          )}

          {/* Status filter */}
          <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
            {["all", "paid", "pending", "failed"].map((f) => (
              <button key={f} type="button"
                onClick={() => { setAiPurchaseFilter(f); setAiNextCursor(null); }}
                style={{
                  padding: "6px 14px", borderRadius: 20, border: "1px solid var(--color-border)",
                  background: aiPurchaseFilter === f ? "var(--color-primary)" : "transparent",
                  color: aiPurchaseFilter === f ? "#fff" : "var(--color-text-muted)",
                  cursor: "pointer", fontSize: "0.82rem", fontWeight: 500,
                }}>
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>

          {/* Table */}
          <div className="card" style={{ overflow: "auto" }}>
            <table className="responsive-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid var(--color-border)" }}>
                  <th style={{ textAlign: "left", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Seller</th>
                  <th style={{ textAlign: "left", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Pack</th>
                  <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Credits</th>
                  <th style={{ textAlign: "right", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Amount</th>
                  <th style={{ textAlign: "left", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Reference</th>
                  <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Status</th>
                  <th style={{ textAlign: "left", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Date</th>
                </tr>
              </thead>
              <tbody>
                {aiPurchases.map((p) => (
                  <tr key={p.id} style={{ borderBottom: "1px solid var(--color-border)" }}>
                    <td style={{ padding: "0.75rem 0.5rem" }}>
                      <div style={{ fontWeight: 600 }}>{p.sellerName}</div>
                      <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>{p.sellerEmail}</div>
                    </td>
                    <td style={{ padding: "0.75rem 0.5rem" }}>{p.packName}</td>
                    <td style={{ padding: "0.75rem 0.5rem", textAlign: "center", fontWeight: 600 }}>{p.credits}</td>
                    <td style={{ padding: "0.75rem 0.5rem", textAlign: "right", fontWeight: 600 }}>R{p.amountZar.toFixed(2)}</td>
                    <td style={{ padding: "0.75rem 0.5rem", fontSize: "0.78rem", fontFamily: "monospace" }}>{p.paymentRef}</td>
                    <td style={{ padding: "0.75rem 0.5rem", textAlign: "center" }}>
                      <span className={`badge badge--${p.status === "paid" ? "published" : p.status === "pending" ? "pending" : "draft"}`}>
                        {p.status}
                      </span>
                    </td>
                    <td style={{ padding: "0.75rem 0.5rem", fontSize: "0.78rem" }}>
                      {new Date(p.purchasedAt).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {aiPurchasesLoading && <div style={{ padding: "2rem", textAlign: "center" }}><div className="spinner" /></div>}

            {!aiPurchasesLoading && aiPurchases.length === 0 && (
              <div style={{ padding: "3rem", textAlign: "center", color: "var(--color-text-muted)" }}>
                No AI credit purchases found.
              </div>
            )}

            {aiNextCursor && !aiPurchasesLoading && (
              <div style={{ padding: "1rem", textAlign: "center" }}>
                <button type="button" className="btn-ghost" onClick={() => loadAiPurchases(aiPurchaseFilter, aiNextCursor)}>
                  Load More
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tracking Input Modal */}
      {trackingOrderId && (
        <Modal title="Shipping Details" onClose={() => setTrackingOrderId(null)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>Courier Name</label>
            <input type="text" value={courierName} onChange={(e) => setCourierName(e.target.value)} placeholder="e.g. The Courier Guy, Aramex"
              style={{ padding: "8px 12px", borderRadius: 6, border: "1px solid var(--glass-border, #d1d5db)", fontSize: "0.9rem" }} />
            <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>Tracking Number</label>
            <input type="text" value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} placeholder="e.g. TCG123456789"
              style={{ padding: "8px 12px", borderRadius: 6, border: "1px solid var(--glass-border, #d1d5db)", fontSize: "0.9rem" }} />
            <button type="button" className="btn" onClick={() => {
              updateStatus(trackingOrderId, "shipped", "shipped", {
                trackingNumber: trackingNumber || undefined,
                courier: courierName || undefined,
              });
              setTrackingOrderId(null);
              setTrackingNumber("");
              setCourierName("");
            }} style={{ marginTop: 8 }}>
              Mark as Shipped
            </button>
          </div>
        </Modal>
      )}

      {/* Notes Modal */}
      {notesOrderId && (
        <Modal title="Order Notes" onClose={() => setNotesOrderId(null)}>
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            <input type="text" value={newNote} onChange={(e) => setNewNote(e.target.value)} placeholder="Add a note..."
              style={{ flex: 1, padding: "8px 12px", borderRadius: 6, border: "1px solid var(--glass-border, #d1d5db)", fontSize: "0.85rem" }}
              onKeyDown={(e) => { if (e.key === "Enter") addNote(); }} />
            <button type="button" className="btn btn-sm" onClick={addNote} disabled={!newNote.trim()}>Add</button>
          </div>
          {notesLoading ? (
            <div style={{ textAlign: "center", padding: 16 }}><div className="spinner" /></div>
          ) : notes.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", textAlign: "center" }}>No notes yet.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {notes.map((n) => (
                <div key={n.id} style={{ padding: "8px 12px", background: "rgba(0,0,0,0.03)", borderRadius: 6, fontSize: "0.85rem" }}>
                  <div style={{ fontWeight: 600, fontSize: "0.78rem", color: "var(--color-text-muted)", marginBottom: 4 }}>
                    {n.admin_name || "Admin"} &middot; {new Date(n.created_at).toLocaleString("en-ZA")}
                  </div>
                  <div>{n.note}</div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}

      {/* Timeline Modal */}
      {timelineOrderId && (
        <Modal title="Order Timeline" onClose={() => setTimelineOrderId(null)}>
          {timelineLoading ? (
            <div style={{ textAlign: "center", padding: 16 }}><div className="spinner" /></div>
          ) : timeline.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", textAlign: "center" }}>No events yet.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 0, position: "relative" }}>
              {/* Vertical line */}
              <div style={{ position: "absolute", left: 14, top: 12, bottom: 12, width: 2, background: "var(--glass-border, #e5e7eb)" }} />
              {timeline.map((e) => (
                <div key={e.id} style={{
                  display: "flex", gap: 12, padding: "8px 0", position: "relative",
                  color: e.event_type === "refund" ? "#ef4444" : "inherit",
                }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: "0.7rem", fontWeight: 700, flexShrink: 0, zIndex: 1,
                    background: e.event_type === "refund" ? "#fef2f2" : e.event_type === "note_added" ? "#fffbeb" : "rgba(99,102,241,0.1)",
                    color: e.event_type === "refund" ? "#ef4444" : e.event_type === "note_added" ? "#f59e0b" : "#6366f1",
                    border: `2px solid ${e.event_type === "refund" ? "#fecaca" : e.event_type === "note_added" ? "#fde68a" : "#c7d2fe"}`,
                  }}>
                    {eventIcon(e.event_type)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "0.85rem" }}>{eventLabel(e)}</div>
                    <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)", marginTop: 2 }}>
                      {e.actor_name || "System"} &middot; {new Date(e.created_at).toLocaleString("en-ZA")}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}

      {/* Print Preview Modal */}
      {previewOrder && (() => {
        const hasBackDesign = !!(previewOrder.design_image_url_back || previewOrder.mockup_image_url_back);
        const warnings = [...validateDesign(previewOrder.design_json, previewOrder.front_safezone_json), ...validateDesign(previewOrder.design_json_back, previewOrder.back_safezone_json)];
        const activeMockup = previewSide === "front" ? previewOrder.mockup_image_url_front : previewOrder.mockup_image_url_back;
        const activeDesign = previewSide === "front" ? previewOrder.design_image_url : previewOrder.design_image_url_back;
        const pct = zipFilesTotal > 0 ? Math.round((zipFilesDone / zipFilesTotal) * 100) : 0;

        return (
          <Modal title={`Print Preview — ${previewOrder.order_ref}`} onClose={() => setPreviewOrder(null)} wide>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>

              {/* Pre-flight checklist */}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", padding: "10px 14px", background: "#f9fafb", borderRadius: 8, fontSize: "0.8rem" }}>
                <span style={{ fontWeight: 700, color: "#374151", marginRight: 4 }}>Pre-flight:</span>
                <span style={{ color: previewOrder.design_image_url ? "#10b981" : "#ef4444" }}>
                  {previewOrder.design_image_url ? "✓" : "✗"} Front design
                </span>
                <span style={{ color: hasBackDesign ? "#10b981" : "#9ca3af" }}>
                  {hasBackDesign ? "✓" : "—"} Back design
                </span>
                <span style={{ color: warnings.length === 0 ? "#10b981" : "#f59e0b" }}>
                  {warnings.length === 0 ? "✓ No warnings" : `⚠ ${warnings.length} warning${warnings.length > 1 ? "s" : ""}`}
                </span>
                <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 5 }}>
                  <span style={{ display: "inline-block", width: 16, height: 16, borderRadius: "50%", background: previewOrder.tshirt_color || "#fff", border: "1px solid #d1d5db" }} />
                  <span style={{ color: "#6b7280" }}>{previewOrder.tshirt_size || "?"} &middot; Qty {previewOrder.quantity}</span>
                </span>
              </div>

              {/* Front / Back tab switcher */}
              <div style={{ display: "flex", gap: 0, borderRadius: 8, border: "1px solid #e5e7eb", overflow: "hidden", alignSelf: "center" }}>
                {(["front", "back"] as const).map((side) => {
                  const hasThisSide = side === "front" ? !!previewOrder.design_image_url : hasBackDesign;
                  const isActive = previewSide === side;
                  return (
                    <button key={side} type="button"
                      disabled={!hasThisSide}
                      onClick={() => setPreviewSide(side)}
                      style={{
                        padding: "8px 28px", fontSize: "0.82rem", fontWeight: 700, border: "none",
                        background: isActive ? "#6366f1" : "#fff",
                        color: isActive ? "#fff" : (hasThisSide ? "#374151" : "#d1d5db"),
                        cursor: hasThisSide ? "pointer" : "not-allowed",
                        textTransform: "uppercase", letterSpacing: "0.05em",
                      }}>
                      {side === "front" ? "▶ Front" : "◀ Back"} {hasThisSide ? "✓" : "✗"}
                    </button>
                  );
                })}
              </div>

              {/* Large single image view */}
              <div style={{ display: "flex", justifyContent: "center", background: "#f9fafb", borderRadius: 10, border: "1px solid #e5e7eb", padding: 16, minHeight: 300 }}>
                {activeMockup ? (
                  <img src={activeMockup} alt={`${previewSide} mockup`}
                    style={{ maxWidth: "100%", maxHeight: 420, objectFit: "contain", borderRadius: 6 }}
                    onError={(e) => {
                      const el = e.target as HTMLImageElement;
                      if (activeDesign && el.src !== activeDesign) { el.src = activeDesign; }
                    }}
                  />
                ) : activeDesign ? (
                  <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", background: previewOrder.tshirt_color || "#f3f4f6", borderRadius: 8, padding: 32, width: "100%", maxWidth: 400 }}>
                    <img src={activeDesign} alt={`${previewSide} design`}
                      style={{ maxWidth: "75%", maxHeight: 340, objectFit: "contain", borderRadius: 4 }} />
                    <div style={{ position: "absolute", bottom: 6, right: 10, fontSize: "0.65rem", color: "rgba(255,255,255,0.8)", background: "rgba(0,0,0,0.35)", borderRadius: 3, padding: "2px 6px" }}>Design only — no mockup</div>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, color: "#9ca3af", minHeight: 200 }}>
                    <svg width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14"/></svg>
                    <span style={{ fontSize: "0.85rem" }}>No {previewSide} design</span>
                  </div>
                )}
              </div>

              {/* Validation warnings (collapsible) */}
              {warnings.length > 0 && (
                <details open>
                  <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "0.82rem", color: "#f59e0b", marginBottom: 4 }}>⚠ {warnings.length} print warning{warnings.length > 1 ? "s" : ""}</summary>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 6 }}>
                    {warnings.map((w, i) => (
                      <div key={i} style={{ padding: "5px 10px", borderRadius: 4, fontSize: "0.78rem", background: w.severity === "error" ? "#fef2f2" : "#fffbeb", color: w.severity === "error" ? "#ef4444" : "#f59e0b" }}>
                        [{w.severity.toUpperCase()}] {w.message}
                      </div>
                    ))}
                  </div>
                </details>
              )}

              {/* Individual file downloads */}
              <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "12px 0", borderTop: "1px solid #f3f4f6" }}>
                <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.05em" }}>Individual Files</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button type="button" disabled={!previewOrder.mockup_image_url_front} onClick={() => downloadMockup(previewOrder, "front")}
                    style={{ padding: "5px 12px", fontSize: "0.78rem", borderRadius: 5, border: "1px solid #d1d5db", background: "#fff", cursor: previewOrder.mockup_image_url_front ? "pointer" : "not-allowed", opacity: previewOrder.mockup_image_url_front ? 1 : 0.4 }}>
                    ⬇ Front Mockup
                  </button>
                  <button type="button" disabled={!previewOrder.mockup_image_url_back} onClick={() => downloadMockup(previewOrder, "back")}
                    style={{ padding: "5px 12px", fontSize: "0.78rem", borderRadius: 5, border: "1px solid #d1d5db", background: "#fff", cursor: previewOrder.mockup_image_url_back ? "pointer" : "not-allowed", opacity: previewOrder.mockup_image_url_back ? 1 : 0.4 }}>
                    ⬇ Back Mockup
                  </button>
                  <button type="button" disabled={!previewOrder.design_image_url} onClick={() => downloadPrintFile(previewOrder, "front")}
                    style={{ padding: "5px 12px", fontSize: "0.78rem", borderRadius: 5, border: "1px solid #8b5cf6", background: "#fff", color: "#7c3aed", cursor: previewOrder.design_image_url ? "pointer" : "not-allowed", opacity: previewOrder.design_image_url ? 1 : 0.4 }}>
                    ⬇ Front Print File
                  </button>
                  <button type="button" disabled={!previewOrder.design_image_url_back} onClick={() => downloadPrintFile(previewOrder, "back")}
                    style={{ padding: "5px 12px", fontSize: "0.78rem", borderRadius: 5, border: "1px solid #8b5cf6", background: "#fff", color: "#7c3aed", cursor: previewOrder.design_image_url_back ? "pointer" : "not-allowed", opacity: previewOrder.design_image_url_back ? 1 : 0.4 }}>
                    ⬇ Back Print File
                  </button>
                </div>
              </div>

              {/* Primary actions */}
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", paddingTop: 4, borderTop: "1px solid #f3f4f6" }}>
                <select value={exportDpi} onChange={(e) => setExportDpi(Number(e.target.value))}
                  style={{ padding: "6px 10px", borderRadius: 6, border: "1px solid #d1d5db", fontSize: "0.82rem" }}>
                  <option value={150}>150 DPI (draft)</option>
                  <option value={300}>300 DPI (standard)</option>
                  <option value={600}>600 DPI (high quality)</option>
                </select>

                <button type="button" disabled={downloadingZip} onClick={() => downloadAllForOrder(previewOrder)}
                  style={{ padding: "6px 16px", borderRadius: 6, border: "none", background: downloadingZip ? "#9ca3af" : "#10b981", color: "white", fontWeight: 700, fontSize: "0.82rem", cursor: downloadingZip ? "wait" : "pointer", minWidth: 180 }}>
                  {downloadingZip ? `${zipProgress} (${zipFilesDone}/${zipFilesTotal})` : "⬇ Download All (ZIP)"}
                </button>

                {/* ZIP progress bar */}
                {downloadingZip && zipFilesTotal > 0 && (
                  <div style={{ flex: 1, minWidth: 120, height: 6, background: "#e5e7eb", borderRadius: 3, overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${pct}%`, background: "#10b981", borderRadius: 3, transition: "width 0.3s ease" }} />
                  </div>
                )}

                <button type="button" onClick={() => openPrintSheet(previewOrder)}
                  style={{ padding: "6px 14px", borderRadius: 6, border: "1px solid #d1d5db", background: "#fff", fontSize: "0.82rem", cursor: "pointer" }}>
                  🖨 Print Sheet
                </button>

                <button type="button" onClick={() => copyOrderDetails(previewOrder)}
                  style={{ padding: "6px 14px", borderRadius: 6, border: "1px solid #d1d5db", background: copiedDetails ? "#ecfdf5" : "#fff", color: copiedDetails ? "#10b981" : "#374151", fontSize: "0.82rem", cursor: "pointer", transition: "all 0.2s" }}>
                  {copiedDetails ? "✓ Copied!" : "📋 Copy Details"}
                </button>
              </div>

              {/* Instruction sheet preview */}
              <details style={{ fontSize: "0.8rem" }}>
                <summary style={{ cursor: "pointer", fontWeight: 600, color: "#6b7280" }}>View Instruction Sheet</summary>
                <pre style={{ marginTop: 8, padding: 12, background: "#f9fafb", borderRadius: 6, fontSize: "0.72rem", whiteSpace: "pre-wrap", maxHeight: 200, overflow: "auto" }}>
                  {generateInstructionSheet(previewOrder)}
                </pre>
              </details>
            </div>
          </Modal>
        );
      })()}

      {/* Batch confirm modal — prompt to mark as printing after download */}
      {showBatchConfirm && (
        <Modal title="Mark Orders as Printing?" onClose={() => setShowBatchConfirm(false)}>
          <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)", marginBottom: 16 }}>
            You just downloaded print files for <strong>{selectedIds.size}</strong> order{selectedIds.size > 1 ? "s" : ""}.
            Would you like to mark them as <strong>"printing"</strong>?
          </p>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="btn-outline btn-sm" onClick={() => setShowBatchConfirm(false)}>
              No, keep current status
            </button>
            <button type="button" className="btn btn-sm" onClick={batchMarkPrinting}
              style={{ background: "#8b5cf6", color: "white" }}>
              Yes, mark as printing
            </button>
          </div>
        </Modal>
      )}

      {/* Refund Modal */}
      {refundOrderId && (
        <Modal title="Refund Order" onClose={() => setRefundOrderId(null)}>
          <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", marginBottom: 12 }}>
            This will refund the order, deduct from the seller's balance, and notify the buyer.
          </p>
          <label style={{ fontSize: "0.85rem", fontWeight: 600, display: "block", marginBottom: 4 }}>Reason for refund</label>
          <textarea value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Enter refund reason..."
            rows={3} style={{ width: "100%", padding: "8px 12px", borderRadius: 6, border: "1px solid var(--glass-border, #d1d5db)", fontSize: "0.85rem", resize: "vertical" }} />
          <div style={{ display: "flex", gap: 8, marginTop: 16, justifyContent: "flex-end" }}>
            <button type="button" className="btn-outline btn-sm" onClick={() => setRefundOrderId(null)}>Cancel</button>
            <button type="button" className="btn btn-sm" onClick={refundOrder} disabled={!refundReason.trim()}
              style={{ background: "#ef4444", color: "white" }}>
              Confirm Refund
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
