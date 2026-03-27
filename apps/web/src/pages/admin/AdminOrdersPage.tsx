import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE as API, authFetch } from "../../lib/api";
import JSZip from "jszip";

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
  warnings?: PrintWarning[];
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

export function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [activeTab, setActiveTab] = useState<"orders" | "print-queue" | "ai-purchases">("orders");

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

  // Print improvements state
  const [previewOrder, setPreviewOrder] = useState<AdminOrder | null>(null); // #5: Print preview modal
  const [exportDpi, setExportDpi] = useState(300); // #6: Custom DPI selector
  const [downloadFilter, setDownloadFilter] = useState<"all" | "downloaded" | "not-downloaded">("all"); // #8: Download filter
  const [showBatchConfirm, setShowBatchConfirm] = useState(false); // #9: Bulk status after download
  const [downloadingZip, setDownloadingZip] = useState(false); // #1: ZIP bundle progress

  // Partner assignment
  const [partners, setPartners] = useState<{id: string; name: string; company_name: string | null}[]>([]);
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

  const load = useCallback(() => {
    setLoading(true);
    authFetch(`${API}/admin/orders`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setOrders(data.orders || []))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const loadPartners = useCallback(() => {
    authFetch(`${API}/admin/partners`)
      .then((r) => r.ok ? r.json() : Promise.reject())
      .then((data) => {
        setPartners((data.partners || []).filter((p: {isActive: boolean}) => p.isActive).map((p: {id: string; name: string; companyName: string | null}) => ({ id: p.id, name: p.name, company_name: p.companyName })));
      })
      .catch(() => {});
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
      .catch(() => {});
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
  const validateDesign = (designJson: string | null): PrintWarning[] => {
    if (!designJson) return [];
    try {
      const data = JSON.parse(designJson);
      const objects = Array.isArray(data) ? data : data.objects || [];
      const warnings: PrintWarning[] = [];
      const safezone = { x: 170, y: 110, w: 160, h: 226 };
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

  /** #2: Generate print instruction sheet as text content */
  const generateInstructionSheet = (order: AdminOrder): string => {
    const warnings = validateDesign(order.design_json);
    const warningsBack = validateDesign(order.design_json_back);
    const allWarnings = [...warnings, ...warningsBack];
    return [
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
      `Color: ${order.tshirt_color || "N/A"}`,
      `Size: ${order.tshirt_size || "N/A"}`,
      `Quantity: ${order.quantity}`,
      ``,
      `--- PRINT FILES ---`,
      `Front: ${order.design_image_url ? "YES" : "NO"}`,
      `Back: ${order.design_image_url_back ? "YES" : "NO"}`,
      `Export DPI: ${exportDpi}`,
      ``,
      `--- CUSTOMER ---`,
      `Name: ${order.buyer_name || "N/A"}`,
      `Email: ${order.buyer_email}`,
      `Shipping: ${order.shipping_address || "N/A"}`,
      ``,
      `--- SELLER ---`,
      `Seller: ${order.seller_name || order.store_slug || "N/A"}`,
      ``,
      allWarnings.length > 0 ? `--- WARNINGS ---` : `--- NO WARNINGS ---`,
      ...allWarnings.map(w => `[${w.severity.toUpperCase()}] ${w.message}`),
      ``,
      `======================================`,
      `  END OF INSTRUCTION SHEET`,
      `======================================`,
    ].join("\n");
  };

  /** #4: Download all files for a single order */
  const downloadAllForOrder = async (order: AdminOrder) => {
    const zip = new JSZip();
    const slug = (order.product_name || "design").replace(/\s+/g, "-");

    const fetchFile = async (url: string): Promise<Blob | null> => {
      try {
        const res = await fetch(url);
        return res.ok ? await res.blob() : null;
      } catch { return null; }
    };

    // Fetch all available files
    const types = ["print-front", "print-back", "mockup-front", "mockup-back"];
    for (const type of types) {
      try {
        const res = await authFetch(`${API}/admin/orders/${order.id}/download/${type}`);
        if (!res.ok) continue;
        const data = await res.json() as { url: string; filename: string };
        const blob = await fetchFile(data.url);
        if (blob) zip.file(data.filename, blob);
      } catch { /* skip */ }
    }

    // Add instruction sheet
    zip.file(`instruction-${order.order_ref}.txt`, generateInstructionSheet(order));

    const content = await zip.generateAsync({ type: "blob" });
    const blobUrl = URL.createObjectURL(content);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = `${order.order_ref}_${slug}_x${order.quantity}_all.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  };

  /** #1: ZIP bundle download — batch download all selected orders as a single ZIP */
  const downloadBatchPrintFiles = async () => {
    if (selectedIds.size === 0) return;
    setDownloadingZip(true);
    try {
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

  /** #9: Bulk status update after download — set selected orders to "submitted" */
  const batchMarkSubmitted = async () => {
    if (selectedIds.size === 0) return;
    await authFetch(`${API}/admin/orders/batch-status`, {
      method: "PUT",
      body: JSON.stringify({
        orderIds: [...selectedIds],
        fulfillmentStatus: "submitted",
      }),
    });
    setShowBatchConfirm(false);
    setSelectedIds(new Set());
    load();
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

  // ---- Actions dropdown for table rows ----
  const ActionsDropdown = ({ order }: { order: AdminOrder }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
      if (!open) return;
      const handler = (e: MouseEvent) => {
        if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
      };
      document.addEventListener("mousedown", handler);
      return () => document.removeEventListener("mousedown", handler);
    }, [open]);

    const o = order;
    return (
      <div ref={ref} style={{ position: "relative", display: "inline-block" }}>
        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
          {/* Primary action: Print Front */}
          <button type="button" onClick={() => downloadPrintFile(o, "front")} disabled={!o.design_image_url}
            style={{ padding: "3px 8px", fontSize: "0.72rem", fontWeight: 600, background: "var(--color-primary, #6366f1)", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer", whiteSpace: "nowrap" }}>
            Print
          </button>
          <button type="button" onClick={() => setPreviewOrder(o)}
            style={{ padding: "3px 8px", fontSize: "0.72rem", background: "transparent", color: "var(--color-text-muted, #6b7280)", border: "1px solid var(--glass-border, #d1d5db)", borderRadius: 4, cursor: "pointer", whiteSpace: "nowrap" }}>
            Preview
          </button>
          <button type="button" onClick={() => setOpen(!open)}
            style={{ padding: "3px 6px", fontSize: "0.82rem", background: "transparent", color: "var(--color-text-muted, #6b7280)", border: "1px solid var(--glass-border, #d1d5db)", borderRadius: 4, cursor: "pointer", lineHeight: 1 }}>
            ...
          </button>
        </div>
        {open && (
          <div style={{
            position: "absolute", right: 0, top: "100%", marginTop: 4, background: "#fff", border: "1px solid #e5e7eb",
            borderRadius: 8, boxShadow: "0 8px 24px rgba(0,0,0,0.12)", minWidth: 200, zIndex: 50, padding: "4px 0",
            fontSize: "0.8rem",
          }}>
            {/* Downloads group */}
            <div style={{ padding: "4px 12px", fontSize: "0.68rem", color: "#9ca3af", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Downloads</div>
            <button type="button" onClick={() => { downloadMockup(o, "front"); setOpen(false); }} disabled={!o.mockup_image_url_front}
              style={menuItemStyle}>Mockup Front</button>
            {o.mockup_image_url_back && (
              <button type="button" onClick={() => { downloadMockup(o, "back"); setOpen(false); }} style={menuItemStyle}>Mockup Back</button>
            )}
            {o.design_image_url_back && (
              <button type="button" onClick={() => { downloadPrintFile(o, "back"); setOpen(false); }} style={menuItemStyle}>Print Back</button>
            )}
            <button type="button" onClick={() => { downloadAllForOrder(o); setOpen(false); }}
              style={{ ...menuItemStyle, color: "#10b981", fontWeight: 600 }}>Download All (ZIP)</button>

            <div style={{ height: 1, background: "#f3f4f6", margin: "4px 0" }} />

            {/* Status group */}
            <div style={{ padding: "4px 12px", fontSize: "0.68rem", color: "#9ca3af", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Status</div>
            <div style={{ padding: "4px 12px" }}>
              <select value={o.status} onChange={(e) => { updateStatus(o.id, e.target.value); setOpen(false); }}
                style={{ width: "100%", padding: "4px 6px", fontSize: "0.78rem", borderRadius: 4, border: "1px solid #e5e7eb", cursor: "pointer" }}>
                {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
              </select>
            </div>
            <div style={{ padding: "4px 12px" }}>
              <select value={o.fulfillment_status} onChange={(e) => {
                if (e.target.value === "shipped") { setTrackingOrderId(o.id); } else { updateStatus(o.id, o.status, e.target.value); }
                setOpen(false);
              }}
                style={{ width: "100%", padding: "4px 6px", fontSize: "0.78rem", borderRadius: 4, border: "1px solid #e5e7eb", cursor: "pointer" }}>
                {FULFILLMENT_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
              </select>
            </div>

            {/* Print queue quick actions */}
            {activeTab === "print-queue" && o.fulfillment_status === "processing" && (
              <button type="button" onClick={() => { updateStatus(o.id, o.status, "printing"); setOpen(false); }}
                style={{ ...menuItemStyle, color: "#8b5cf6", fontWeight: 600 }}>Start Printing</button>
            )}
            {activeTab === "print-queue" && o.fulfillment_status === "printing" && (
              <button type="button" onClick={() => { setTrackingOrderId(o.id); setOpen(false); }}
                style={{ ...menuItemStyle, color: "#06b6d4", fontWeight: 600 }}>Mark Shipped</button>
            )}

            <div style={{ height: 1, background: "#f3f4f6", margin: "4px 0" }} />

            {/* Partner assignment */}
            {assignedPartners[o.id] ? (
              <div style={{ padding: "6px 12px", fontSize: "0.78rem", color: "#8b5cf6" }}>Partner: {assignedPartners[o.id]}</div>
            ) : (
              <button type="button" onClick={() => { setAssigningOrderId(o.id); setOpen(false); }}
                style={{ ...menuItemStyle, color: "#8b5cf6" }}>Assign Partner</button>
            )}

            <div style={{ height: 1, background: "#f3f4f6", margin: "4px 0" }} />

            {/* Other actions */}
            <button type="button" onClick={() => { loadNotes(o.id); setOpen(false); }} style={menuItemStyle}>Notes</button>
            <button type="button" onClick={() => { loadTimeline(o.id); setOpen(false); }} style={menuItemStyle}>Timeline</button>
            {["paid", "completed", "shipped", "delivered"].includes(o.status) && o.status !== "refunded" && (
              <button type="button" onClick={() => { setRefundOrderId(o.id); setRefundReason(""); setOpen(false); }}
                style={{ ...menuItemStyle, color: "#ef4444" }}>Refund</button>
            )}
          </div>
        )}
      </div>
    );
  };

  const menuItemStyle: React.CSSProperties = {
    display: "block", width: "100%", textAlign: "left", padding: "6px 12px", background: "none",
    border: "none", cursor: "pointer", fontSize: "0.8rem", color: "#374151",
  };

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
        <div className="card" style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem", whiteSpace: "nowrap" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
                <th style={{ width: 32, padding: "8px 4px", textAlign: "center" }}>
                  <input type="checkbox" checked={selectedIds.size === displayedOrders.length && displayedOrders.length > 0} onChange={toggleSelectAll} />
                </th>
                <th style={{ padding: "8px 8px", textAlign: "left", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Ref</th>
                <th style={{ padding: "8px 8px", textAlign: "left", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Seller</th>
                <th style={{ padding: "8px 8px", textAlign: "left", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Product</th>
                <th style={{ padding: "8px 8px", textAlign: "center", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em", width: 40 }}>Color</th>
                <th style={{ padding: "8px 8px", textAlign: "left", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Customer</th>
                <th style={{ padding: "8px 8px", textAlign: "right", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Total</th>
                <th style={{ padding: "8px 8px", textAlign: "center", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Status</th>
                <th style={{ padding: "8px 8px", textAlign: "center", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Fulfillment</th>
                <th style={{ padding: "8px 8px", textAlign: "left", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Date</th>
                <th style={{ padding: "8px 8px", textAlign: "right", fontWeight: 600, fontSize: "0.75rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {displayedOrders.map((o) => (
                <tr key={o.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                  <td style={{ padding: "6px 4px", textAlign: "center" }}>
                    <input type="checkbox" checked={selectedIds.has(o.id)} onChange={() => toggleSelect(o.id)} />
                  </td>
                  <td style={{ padding: "6px 8px", fontWeight: 600, fontFamily: "var(--font-mono, monospace)", fontSize: "0.75rem", maxWidth: 110, overflow: "hidden", textOverflow: "ellipsis" }} title={o.order_ref}>
                    {o.order_ref}
                  </td>
                  <td style={{ padding: "6px 8px", maxWidth: 110, overflow: "hidden", textOverflow: "ellipsis" }} title={o.seller_name || o.store_slug || ""}>
                    {o.seller_name || o.store_slug || "\u2014"}
                  </td>
                  <td style={{ padding: "6px 8px", maxWidth: 130, overflow: "hidden", textOverflow: "ellipsis" }} title={o.product_name || ""}>
                    {o.product_name || "\u2014"}
                  </td>
                  <td style={{ padding: "6px 8px", textAlign: "center" }}>
                    <span style={{
                      display: "inline-block", width: 18, height: 18, borderRadius: 3,
                      background: o.tshirt_color || "#fff",
                      border: "1px solid #ccc", verticalAlign: "middle",
                    }} title={o.tshirt_color} />
                  </td>
                  <td style={{ padding: "6px 8px", maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis" }} title={o.buyer_email}>
                    {o.buyer_email}
                  </td>
                  <td style={{ padding: "6px 8px", fontWeight: 600, textAlign: "right" }}>R{(o.subtotal || 0).toFixed(2)}</td>
                  <td style={{ padding: "6px 8px", textAlign: "center" }}>
                    <span className={statusClass(o.status)} style={{ fontSize: "0.72rem", whiteSpace: "nowrap" }}>{o.status.replace(/_/g, " ")}</span>
                  </td>
                  <td style={{ padding: "6px 8px", textAlign: "center" }}>
                    <span className={fulfillmentClass(o.fulfillment_status)} style={{ fontSize: "0.72rem", whiteSpace: "nowrap" }}>{o.fulfillment_status.replace(/_/g, " ")}</span>
                  </td>
                  <td style={{ padding: "6px 8px", fontSize: "0.75rem", color: "#6b7280" }}>
                    {new Date(o.created_at).toLocaleDateString("en-ZA")}
                    {o.print_downloaded_at && (
                      <div style={{ fontSize: "0.65rem", color: "#10b981", fontWeight: 600, marginTop: 1 }}>Downloaded</div>
                    )}
                    {(() => {
                      const w = validateDesign(o.design_json);
                      const wb = validateDesign(o.design_json_back);
                      const all = [...w, ...wb];
                      if (all.length === 0) return null;
                      const hasError = all.some(x => x.severity === "error");
                      return (
                        <div style={{ fontSize: "0.65rem", color: hasError ? "#ef4444" : "#f59e0b", fontWeight: 600, marginTop: 1, cursor: "pointer" }}
                          title={all.map(x => x.message).join("\n")}>
                          {all.length} warning{all.length > 1 ? "s" : ""}
                        </div>
                      );
                    })()}
                  </td>
                  <td style={{ padding: "6px 8px", textAlign: "right" }}>
                    <ActionsDropdown order={o} />
                    {/* Tracking info inline badge */}
                    {o.tracking_number && (
                      <div style={{ fontSize: "0.65rem", color: "#6b7280", marginTop: 2 }} title={`${o.courier || ""} ${o.tracking_number}`}>
                        {o.courier ? `${o.courier}: ` : ""}{o.tracking_number.slice(0, 12)}{o.tracking_number.length > 12 ? "..." : ""}
                      </div>
                    )}
                    {/* Partner badge */}
                    {assignedPartners[o.id] && (
                      <div style={{ fontSize: "0.65rem", color: "#8b5cf6", fontWeight: 600, marginTop: 1 }}>{assignedPartners[o.id]}</div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      ))}

      {/* Partner assignment modal (shown when assigning from dropdown) */}
      {assigningOrderId && (
        <Modal title="Assign Partner" onClose={() => setAssigningOrderId(null)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {partners.length === 0 ? (
              <p style={{ color: "#6b7280", fontSize: "0.85rem" }}>No active partners available.</p>
            ) : partners.map((p) => (
              <button key={p.id} type="button" onClick={() => assignToPartner(assigningOrderId, p.id)}
                style={{ padding: "10px 14px", border: "1px solid #e5e7eb", borderRadius: 6, background: "#fff", cursor: "pointer", textAlign: "left", fontSize: "0.85rem" }}>
                <strong>{p.name}</strong>{p.company_name ? ` \u2014 ${p.company_name}` : ""}
              </button>
            ))}
          </div>
        </Modal>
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

      {/* #5: Print Preview Modal */}
      {previewOrder && (
        <Modal title={`Print Preview \u2014 ${previewOrder.order_ref}`} onClose={() => setPreviewOrder(null)} wide>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Order details summary */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, fontSize: "0.82rem", padding: "10px 14px", background: "#f9fafb", borderRadius: 8 }}>
              <div><span style={{ color: "#6b7280" }}>Product:</span> <strong>{previewOrder.product_name}</strong></div>
              <div><span style={{ color: "#6b7280" }}>Qty:</span> <strong>{previewOrder.quantity}</strong></div>
              <div><span style={{ color: "#6b7280" }}>Size:</span> {previewOrder.tshirt_size || "N/A"}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ color: "#6b7280" }}>Color:</span>
                <span style={{ display: "inline-block", width: 14, height: 14, borderRadius: 3, background: previewOrder.tshirt_color || "#fff", border: "1px solid #d1d5db" }} />
                <span>{previewOrder.tshirt_color || "N/A"}</span>
              </div>
              <div><span style={{ color: "#6b7280" }}>Customer:</span> {previewOrder.buyer_name || previewOrder.buyer_email}</div>
              <div><span style={{ color: "#6b7280" }}>Shipping:</span> {previewOrder.shipping_address || "N/A"}</div>
            </div>

            {/* Main preview area: show mockup if available, otherwise show print design on white bg */}
            <div style={{ display: "flex", gap: 16, justifyContent: "center", flexWrap: "wrap" }}>
              {/* Front side */}
              <div style={{ textAlign: "center", flex: "0 1 300px" }}>
                <div style={{ fontSize: "0.75rem", fontWeight: 600, marginBottom: 6, color: "#374151" }}>Front</div>
                <div style={{
                  background: "#ffffff", borderRadius: 8, border: "1px solid #e5e7eb",
                  padding: 12, display: "flex", alignItems: "center", justifyContent: "center",
                  minHeight: 220,
                }}>
                  {previewOrder.mockup_image_url_front ? (
                    <img src={previewOrder.mockup_image_url_front} alt="Front Mockup"
                      style={{ maxWidth: "100%", maxHeight: 280, objectFit: "contain", borderRadius: 4 }}
                      onError={(e) => {
                        // Fallback to design image if mockup fails
                        if (previewOrder.design_image_url) (e.target as HTMLImageElement).src = previewOrder.design_image_url;
                      }}
                    />
                  ) : previewOrder.design_image_url ? (
                    <img src={previewOrder.design_image_url} alt="Front Design"
                      style={{ maxWidth: "100%", maxHeight: 280, objectFit: "contain", borderRadius: 4 }} />
                  ) : (
                    <div style={{ color: "#9ca3af", fontSize: "0.82rem" }}>No front image</div>
                  )}
                </div>
              </div>

              {/* Back side (only if there is a back design) */}
              {(previewOrder.design_image_url_back || previewOrder.mockup_image_url_back) && (
                <div style={{ textAlign: "center", flex: "0 1 300px" }}>
                  <div style={{ fontSize: "0.75rem", fontWeight: 600, marginBottom: 6, color: "#374151" }}>Back</div>
                  <div style={{
                    background: "#ffffff", borderRadius: 8, border: "1px solid #e5e7eb",
                    padding: 12, display: "flex", alignItems: "center", justifyContent: "center",
                    minHeight: 220,
                  }}>
                    {previewOrder.mockup_image_url_back ? (
                      <img src={previewOrder.mockup_image_url_back} alt="Back Mockup"
                        style={{ maxWidth: "100%", maxHeight: 280, objectFit: "contain", borderRadius: 4 }}
                        onError={(e) => {
                          if (previewOrder.design_image_url_back) (e.target as HTMLImageElement).src = previewOrder.design_image_url_back;
                        }}
                      />
                    ) : previewOrder.design_image_url_back ? (
                      <img src={previewOrder.design_image_url_back} alt="Back Design"
                        style={{ maxWidth: "100%", maxHeight: 280, objectFit: "contain", borderRadius: 4 }} />
                    ) : null}
                  </div>
                </div>
              )}
            </div>

            {/* #10: Validation warnings */}
            {(() => {
              const w = [...validateDesign(previewOrder.design_json), ...validateDesign(previewOrder.design_json_back)];
              if (w.length === 0) return (
                <div style={{ padding: "8px 12px", background: "#ecfdf5", borderRadius: 6, fontSize: "0.82rem", color: "#10b981", fontWeight: 600 }}>
                  No print warnings \u2014 design looks good
                </div>
              );
              return (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <div style={{ fontSize: "0.82rem", fontWeight: 600, color: "#f59e0b" }}>Print Warnings:</div>
                  {w.map((warning, i) => (
                    <div key={i} style={{
                      padding: "5px 10px", borderRadius: 4, fontSize: "0.78rem",
                      background: warning.severity === "error" ? "#fef2f2" : "#fffbeb",
                      color: warning.severity === "error" ? "#ef4444" : "#f59e0b",
                    }}>
                      [{warning.severity.toUpperCase()}] {warning.message}
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* #6: DPI selector + download buttons */}
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", paddingTop: 4, borderTop: "1px solid #f3f4f6" }}>
              <select value={exportDpi} onChange={(e) => setExportDpi(Number(e.target.value))}
                style={{ padding: "6px 10px", borderRadius: 6, border: "1px solid #d1d5db", fontSize: "0.82rem" }}>
                <option value={150}>150 DPI (draft)</option>
                <option value={300}>300 DPI (standard)</option>
                <option value={600}>600 DPI (high quality)</option>
              </select>
              <button type="button" onClick={() => { downloadAllForOrder(previewOrder); setPreviewOrder(null); }}
                style={{ padding: "6px 14px", borderRadius: 6, border: "none", background: "#10b981", color: "white", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                Download All (ZIP)
              </button>
              <button type="button" onClick={() => downloadPrintFile(previewOrder, "front")}
                style={{ padding: "6px 14px", borderRadius: 6, border: "1px solid #d1d5db", background: "#fff", fontSize: "0.82rem", cursor: "pointer" }}>
                Print Front
              </button>
              {previewOrder.design_image_url_back && (
                <button type="button" onClick={() => downloadPrintFile(previewOrder, "back")}
                  style={{ padding: "6px 14px", borderRadius: 6, border: "1px solid #d1d5db", background: "#fff", fontSize: "0.82rem", cursor: "pointer" }}>
                  Print Back
                </button>
              )}
              <button type="button" onClick={() => downloadPrintReady(previewOrder, "front")}
                style={{ padding: "6px 14px", borderRadius: 6, border: "1px solid #8b5cf6", background: "#fff", color: "#8b5cf6", fontSize: "0.82rem", cursor: "pointer" }}>
                Print-Ready Front
              </button>
              {previewOrder.design_image_url_back && (
                <button type="button" onClick={() => downloadPrintReady(previewOrder, "back")}
                  style={{ padding: "6px 14px", borderRadius: 6, border: "1px solid #8b5cf6", background: "#fff", color: "#8b5cf6", fontSize: "0.82rem", cursor: "pointer" }}>
                  Print-Ready Back
                </button>
              )}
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
      )}

      {/* #9: Batch confirm modal — prompt to mark as submitted after download */}
      {showBatchConfirm && (
        <Modal title="Update Order Status?" onClose={() => setShowBatchConfirm(false)}>
          <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)", marginBottom: 16 }}>
            You just downloaded print files for <strong>{selectedIds.size}</strong> order{selectedIds.size > 1 ? "s" : ""}.
            Would you like to mark them as <strong>"submitted"</strong> for printing?
          </p>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="btn-outline btn-sm" onClick={() => setShowBatchConfirm(false)}>
              No, keep current status
            </button>
            <button type="button" className="btn btn-sm" onClick={batchMarkSubmitted}
              style={{ background: "#8b5cf6", color: "white" }}>
              Yes, mark as submitted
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
