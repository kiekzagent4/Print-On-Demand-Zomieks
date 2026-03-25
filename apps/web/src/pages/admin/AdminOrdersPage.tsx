import { useCallback, useEffect, useState } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE as API } from "../../lib/api";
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
  const { user } = useAuth();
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

  const headers = useCallback(() => getAuthHeaders(user), [user]);
  const jsonHeaders = useCallback(() => ({ ...getAuthHeaders(user), "Content-Type": "application/json" }), [user]);

  const load = useCallback(() => {
    setLoading(true);
    fetch(`${API}/admin/orders`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setOrders(data.orders || []))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, [headers]);

  useEffect(() => { load(); }, [load]);

  const loadPartners = useCallback(() => {
    fetch(`${API}/admin/partners`, { headers: headers() })
      .then((r) => r.ok ? r.json() : Promise.reject())
      .then((data) => {
        setPartners((data.partners || []).filter((p: {isActive: boolean}) => p.isActive).map((p: {id: string; name: string; companyName: string | null}) => ({ id: p.id, name: p.name, company_name: p.companyName })));
      })
      .catch(() => {});
  }, [headers]);

  const loadAssignments = useCallback(() => {
    fetch(`${API}/admin/partner-orders`, { headers: headers() })
      .then((r) => r.ok ? r.json() : Promise.reject())
      .then((data) => {
        const map: Record<string, string> = {};
        for (const po of (data.orders || [])) {
          map[po.order_id || po.orderId] = po.partner_name || po.partnerName || "Assigned";
        }
        setAssignedPartners(map);
      })
      .catch(() => {});
  }, [headers]);

  useEffect(() => { loadPartners(); loadAssignments(); }, [loadPartners, loadAssignments]);

  const loadAiPurchases = useCallback(async (statusFilter?: string, cursor?: string) => {
    setAiPurchasesLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter && statusFilter !== "all") params.set("status", statusFilter);
      if (cursor) params.set("cursor", cursor);
      const res = await fetch(`${API}/admin/ai/credit-purchases?${params}`, { headers: headers() });
      if (res.ok) {
        const data = await res.json();
        setAiPurchases(cursor ? (prev) => [...prev, ...data.purchases] : data.purchases);
        setAiPurchaseStats(data.stats);
        setAiNextCursor(data.nextCursor);
      }
    } catch { /* silent */ }
    setAiPurchasesLoading(false);
  }, [headers]);

  useEffect(() => {
    if (activeTab === "ai-purchases") loadAiPurchases(aiPurchaseFilter);
  }, [activeTab, aiPurchaseFilter, loadAiPurchases]);

  const assignToPartner = async (orderId: string, partnerId: string) => {
    try {
      const res = await fetch(`${API}/admin/orders/${orderId}/assign-partner`, {
        method: "POST",
        headers: jsonHeaders(),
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
    await fetch(`${API}/admin/orders/${orderId}/status`, {
      method: "PUT",
      headers: jsonHeaders(),
      body: JSON.stringify({ status, fulfillmentStatus, ...tracking }),
    });
    load();
  };

  const batchUpdate = async () => {
    if (selectedIds.size === 0) return;
    await fetch(`${API}/admin/orders/batch-status`, {
      method: "PUT",
      headers: jsonHeaders(),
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
      const res = await fetch(`${API}/admin/orders/${orderId}/notes`, { headers: headers() });
      const data = await res.json();
      setNotes(data.notes || []);
    } catch { setNotes([]); }
    setNotesLoading(false);
  };

  const addNote = async () => {
    if (!notesOrderId || !newNote.trim()) return;
    await fetch(`${API}/admin/orders/${notesOrderId}/notes`, {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({ note: newNote.trim() }),
    });
    setNewNote("");
    loadNotes(notesOrderId);
  };

  const loadTimeline = async (orderId: string) => {
    setTimelineOrderId(orderId);
    setTimelineLoading(true);
    try {
      const res = await fetch(`${API}/admin/orders/${orderId}/timeline`, { headers: headers() });
      const data = await res.json();
      setTimeline(data.events || []);
    } catch { setTimeline([]); }
    setTimelineLoading(false);
  };

  const refundOrder = async () => {
    if (!refundOrderId || !refundReason.trim()) return;
    await fetch(`${API}/admin/orders/${refundOrderId}/refund`, {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({ reason: refundReason.trim() }),
    });
    setRefundOrderId(null);
    setRefundReason("");
    load();
  };

  /** Download a file via the authenticated admin download endpoint */
  const downloadFileAuth = async (orderId: string, type: string, _fallbackFilename: string) => {
    try {
      const token = localStorage.getItem("zomieks_token");
      const res = await fetch(`${API}/admin/orders/${orderId}/download/${type}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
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
    const token = localStorage.getItem("zomieks_token");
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
        const res = await fetch(`${API}/admin/orders/${order.id}/download/${type}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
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
      const token = localStorage.getItem("zomieks_token");
      const selectedOrders = orders.filter(o => selectedIds.has(o.id));

      for (const order of selectedOrders) {
        const folderName = `${order.order_ref}_${(order.product_name || "design").replace(/\s+/g, "-")}_x${order.quantity}`;
        const folder = zip.folder(folderName)!;

        const types = ["print-front", "print-back", "mockup-front", "mockup-back"];
        for (const type of types) {
          try {
            const res = await fetch(`${API}/admin/orders/${order.id}/download/${type}`, {
              headers: { Authorization: `Bearer ${token}` },
            });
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
    await fetch(`${API}/admin/orders/batch-status`, {
      method: "PUT",
      headers: jsonHeaders(),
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
  const Modal = ({ onClose, title, children }: { onClose: () => void; title: string; children: React.ReactNode }) => (
    <div style={{ position: "fixed", inset: 0, zIndex: 400, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)", zIndex: 200 }} onClick={onClose} />
      <div style={{
        position: "relative", background: "var(--color-bg, white)", borderRadius: "var(--radius-lg)", padding: "24px",
        maxWidth: 560, width: "90%", maxHeight: "80vh", overflow: "auto",
        boxShadow: "0 16px 48px rgba(0,0,0,0.15)",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h3 style={{ margin: 0, fontSize: "1.1rem" }}>{title}</h3>
          <button type="button" onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.2rem", color: "var(--color-text-muted)" }}>X</button>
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
        <div className="card" style={{ overflow: "auto" }}>
          <table className="order-table responsive-table">
            <thead>
              <tr>
                <th style={{ width: 36 }}>
                  <input type="checkbox" checked={selectedIds.size === displayedOrders.length && displayedOrders.length > 0} onChange={toggleSelectAll} />
                </th>
                <th>Reference</th>
                <th>Seller</th>
                <th>Product</th>
                <th>Color</th>
                <th>Customer</th>
                <th>Total</th>
                <th>Status</th>
                <th>Fulfillment</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {displayedOrders.map((o) => (
                <tr key={o.id}>
                  <td>
                    <input type="checkbox" checked={selectedIds.has(o.id)} onChange={() => toggleSelect(o.id)} />
                  </td>
                  <td data-label="Ref" style={{ fontWeight: 600, fontFamily: "var(--font-mono)", fontSize: "0.78rem" }}>
                    {o.order_ref}
                  </td>
                  <td data-label="Seller" style={{ fontSize: "0.85rem" }}>{o.seller_name || o.store_slug || "—"}</td>
                  <td data-label="Product" style={{ fontSize: "0.85rem" }}>{o.product_name || "—"}</td>
                  <td data-label="Color">
                    <span style={{
                      display: "inline-block", width: 20, height: 20, borderRadius: 4,
                      background: o.tshirt_color || "#fff",
                      border: "1px solid #ccc", verticalAlign: "middle",
                    }} title={o.tshirt_color} />
                  </td>
                  <td data-label="Customer" style={{ fontSize: "0.85rem" }}>{o.buyer_email}</td>
                  <td data-label="Total" style={{ fontWeight: 600 }}>R{(o.subtotal || 0).toFixed(2)}</td>
                  <td data-label="Status"><span className={statusClass(o.status)}>{o.status.replace(/_/g, " ")}</span></td>
                  <td data-label="Fulfillment"><span className={fulfillmentClass(o.fulfillment_status)}>{o.fulfillment_status.replace(/_/g, " ")}</span></td>
                  <td data-label="Date" style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                    {new Date(o.created_at).toLocaleDateString("en-ZA")}
                    {/* #8: Downloaded badge */}
                    {o.print_downloaded_at && (
                      <div style={{ fontSize: "0.68rem", color: "#10b981", fontWeight: 600, marginTop: 2 }}>
                        Downloaded
                      </div>
                    )}
                    {/* #10: Validation warnings indicator */}
                    {(() => {
                      const w = validateDesign(o.design_json);
                      const wb = validateDesign(o.design_json_back);
                      const all = [...w, ...wb];
                      if (all.length === 0) return null;
                      const hasError = all.some(x => x.severity === "error");
                      return (
                        <div style={{ fontSize: "0.68rem", color: hasError ? "#ef4444" : "#f59e0b", fontWeight: 600, marginTop: 2, cursor: "pointer" }}
                          title={all.map(x => x.message).join("\n")}>
                          {hasError ? "!" : "!"} {all.length} warning{all.length > 1 ? "s" : ""}
                        </div>
                      );
                    })()}
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: "var(--space-1)", flexWrap: "wrap", alignItems: "center" }}>
                      {/* Print file buttons */}
                      <button type="button" className="btn-sm btn-outline" onClick={() => downloadMockup(o, "front")} disabled={!o.mockup_image_url_front} title="Download front mockup">
                        Mockup F
                      </button>
                      {o.mockup_image_url_back && (
                        <button type="button" className="btn-sm btn-outline" onClick={() => downloadMockup(o, "back")} title="Download back mockup">
                          Mockup B
                        </button>
                      )}
                      <button type="button" className="btn-sm btn-outline" onClick={() => downloadPrintFile(o, "front")} disabled={!o.design_image_url}
                        style={{ background: "var(--color-primary)", color: "#fff", border: "none" }} title="Download front print file">
                        Print F
                      </button>
                      {o.design_image_url_back && (
                        <button type="button" className="btn-sm btn-outline" onClick={() => downloadPrintFile(o, "back")}
                          style={{ background: "var(--color-primary)", color: "#fff", border: "none" }} title="Download back print file">
                          Print B
                        </button>
                      )}

                      {/* #5: Print preview button */}
                      <button type="button" className="btn-sm btn-outline" onClick={() => setPreviewOrder(o)}
                        title="Print preview" style={{ fontSize: "0.75rem" }}>
                        Preview
                      </button>
                      {/* #4: One-click Download All */}
                      <button type="button" className="btn-sm btn-outline" onClick={() => downloadAllForOrder(o)}
                        title="Download all files as ZIP" style={{ fontSize: "0.75rem", background: "#10b981", color: "#fff", border: "none" }}>
                        All
                      </button>

                      {/* Print queue quick actions */}
                      {activeTab === "print-queue" && o.fulfillment_status === "processing" && (
                        <button type="button" className="btn-sm" onClick={() => updateStatus(o.id, o.status, "printing")}
                          style={{ background: "#8b5cf6", color: "white", border: "none" }}>
                          Start Printing
                        </button>
                      )}
                      {activeTab === "print-queue" && o.fulfillment_status === "printing" && (
                        <button type="button" className="btn-sm" onClick={() => setTrackingOrderId(o.id)}
                          style={{ background: "#06b6d4", color: "white", border: "none" }}>
                          Mark Shipped
                        </button>
                      )}

                      {/* Status dropdown */}
                      <select
                        className="btn-sm btn-outline"
                        value={o.status}
                        onChange={(e) => updateStatus(o.id, e.target.value)}
                        style={{ padding: "4px 8px", fontSize: "0.75rem", background: "transparent", color: "inherit", border: "1px solid var(--glass-border)", borderRadius: "var(--radius-sm)", cursor: "pointer" }}
                      >
                        {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
                      </select>

                      {/* Fulfillment dropdown */}
                      <select
                        className="btn-sm btn-outline"
                        value={o.fulfillment_status}
                        onChange={(e) => {
                          if (e.target.value === "shipped") {
                            setTrackingOrderId(o.id);
                          } else {
                            updateStatus(o.id, o.status, e.target.value);
                          }
                        }}
                        style={{ padding: "4px 8px", fontSize: "0.75rem", background: "transparent", color: "inherit", border: "1px solid var(--glass-border)", borderRadius: "var(--radius-sm)", cursor: "pointer" }}
                      >
                        {FULFILLMENT_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
                      </select>

                      {/* Tracking info display */}
                      {o.tracking_number && (
                        <span style={{ fontSize: "0.7rem", color: "var(--color-text-muted)", background: "rgba(6,182,212,0.1)", padding: "2px 6px", borderRadius: 4 }}>
                          {o.courier ? `${o.courier}: ` : ""}{o.tracking_number}
                        </span>
                      )}

                      {/* Partner assignment */}
                      {assignedPartners[o.id] ? (
                        <span style={{ fontSize: "0.7rem", color: "#8b5cf6", background: "rgba(139,92,246,0.1)", padding: "2px 6px", borderRadius: 4, fontWeight: 600 }}>
                          {assignedPartners[o.id]}
                        </span>
                      ) : (
                        assigningOrderId === o.id ? (
                          <select
                            autoFocus
                            onChange={(e) => { if (e.target.value) assignToPartner(o.id, e.target.value); }}
                            onBlur={() => setAssigningOrderId(null)}
                            style={{ padding: "4px 8px", fontSize: "0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--glass-border)", cursor: "pointer" }}
                          >
                            <option value="">Select partner...</option>
                            {partners.map((p) => (
                              <option key={p.id} value={p.id}>{p.name}{p.company_name ? ` (${p.company_name})` : ""}</option>
                            ))}
                          </select>
                        ) : (
                          <button type="button" className="btn-sm" onClick={() => setAssigningOrderId(o.id)}
                            style={{ background: "#8b5cf6", color: "white", border: "none", fontSize: "0.75rem" }}>
                            Assign
                          </button>
                        )
                      )}

                      {/* Notes button */}
                      <button type="button" className="btn-sm btn-outline" onClick={() => loadNotes(o.id)} title="Notes"
                        style={{ fontSize: "0.75rem" }}>
                        Notes
                      </button>

                      {/* Timeline button */}
                      <button type="button" className="btn-sm btn-outline" onClick={() => loadTimeline(o.id)} title="Timeline"
                        style={{ fontSize: "0.75rem" }}>
                        Timeline
                      </button>

                      {/* Refund button */}
                      {["paid", "completed", "shipped", "delivered"].includes(o.status) && o.status !== "refunded" && (
                        <button type="button" className="btn-sm" onClick={() => { setRefundOrderId(o.id); setRefundReason(""); }}
                          style={{ background: "#ef4444", color: "white", border: "none", fontSize: "0.75rem" }}>
                          Refund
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
        <Modal title={`Print Preview — ${previewOrder.order_ref}`} onClose={() => setPreviewOrder(null)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Order details summary */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: "0.85rem" }}>
              <div><strong>Product:</strong> {previewOrder.product_name}</div>
              <div><strong>Qty:</strong> {previewOrder.quantity}</div>
              <div><strong>Size:</strong> {previewOrder.tshirt_size || "N/A"}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <strong>Color:</strong>
                <span style={{ display: "inline-block", width: 16, height: 16, borderRadius: 3, background: previewOrder.tshirt_color || "#fff", border: "1px solid #ccc" }} />
                {previewOrder.tshirt_color}
              </div>
              <div><strong>Customer:</strong> {previewOrder.buyer_name || previewOrder.buyer_email}</div>
              <div><strong>Shipping:</strong> {previewOrder.shipping_address || "N/A"}</div>
            </div>

            {/* Image previews */}
            <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
              {previewOrder.design_image_url && (
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "0.75rem", fontWeight: 600, marginBottom: 4 }}>Front Print</div>
                  <img src={previewOrder.design_image_url} alt="Front" style={{ maxWidth: 200, maxHeight: 200, borderRadius: 6, border: "1px solid #e5e7eb" }} />
                </div>
              )}
              {previewOrder.design_image_url_back && (
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "0.75rem", fontWeight: 600, marginBottom: 4 }}>Back Print</div>
                  <img src={previewOrder.design_image_url_back} alt="Back" style={{ maxWidth: 200, maxHeight: 200, borderRadius: 6, border: "1px solid #e5e7eb" }} />
                </div>
              )}
              {previewOrder.mockup_image_url_front && (
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "0.75rem", fontWeight: 600, marginBottom: 4 }}>Front Mockup</div>
                  <img src={previewOrder.mockup_image_url_front} alt="Front Mockup" style={{ maxWidth: 200, maxHeight: 200, borderRadius: 6, border: "1px solid #e5e7eb" }} />
                </div>
              )}
              {previewOrder.mockup_image_url_back && (
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "0.75rem", fontWeight: 600, marginBottom: 4 }}>Back Mockup</div>
                  <img src={previewOrder.mockup_image_url_back} alt="Back Mockup" style={{ maxWidth: 200, maxHeight: 200, borderRadius: 6, border: "1px solid #e5e7eb" }} />
                </div>
              )}
            </div>

            {/* #10: Validation warnings */}
            {(() => {
              const w = [...validateDesign(previewOrder.design_json), ...validateDesign(previewOrder.design_json_back)];
              if (w.length === 0) return (
                <div style={{ padding: "8px 12px", background: "rgba(16,185,129,0.1)", borderRadius: 6, fontSize: "0.82rem", color: "#10b981", fontWeight: 600 }}>
                  No print warnings — design looks good
                </div>
              );
              return (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ fontSize: "0.82rem", fontWeight: 600, color: "#f59e0b" }}>Print Warnings:</div>
                  {w.map((warning, i) => (
                    <div key={i} style={{
                      padding: "6px 10px", borderRadius: 4, fontSize: "0.8rem",
                      background: warning.severity === "error" ? "rgba(239,68,68,0.1)" : "rgba(245,158,11,0.1)",
                      color: warning.severity === "error" ? "#ef4444" : "#f59e0b",
                      border: `1px solid ${warning.severity === "error" ? "rgba(239,68,68,0.2)" : "rgba(245,158,11,0.2)"}`,
                    }}>
                      [{warning.severity.toUpperCase()}] {warning.message}
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* #6: DPI selector + download buttons */}
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <select value={exportDpi} onChange={(e) => setExportDpi(Number(e.target.value))}
                style={{ padding: "6px 10px", borderRadius: 6, border: "1px solid var(--glass-border, #d1d5db)", fontSize: "0.82rem" }}>
                <option value={150}>150 DPI (draft)</option>
                <option value={300}>300 DPI (standard)</option>
                <option value={600}>600 DPI (high quality)</option>
              </select>
              <button type="button" className="btn btn-sm" onClick={() => { downloadAllForOrder(previewOrder); setPreviewOrder(null); }}
                style={{ background: "#10b981", color: "white" }}>
                Download All (ZIP)
              </button>
              <button type="button" className="btn-outline btn-sm" onClick={() => { downloadPrintFile(previewOrder, "front"); }}>
                Print Front
              </button>
              {previewOrder.design_image_url_back && (
                <button type="button" className="btn-outline btn-sm" onClick={() => { downloadPrintFile(previewOrder, "back"); }}>
                  Print Back
                </button>
              )}
              {/* #3: Print-ready with crop marks */}
              <button type="button" className="btn-outline btn-sm" onClick={() => downloadPrintReady(previewOrder, "front")}
                style={{ borderColor: "#8b5cf6", color: "#8b5cf6" }}>
                Print-Ready Front
              </button>
              {previewOrder.design_image_url_back && (
                <button type="button" className="btn-outline btn-sm" onClick={() => downloadPrintReady(previewOrder, "back")}
                  style={{ borderColor: "#8b5cf6", color: "#8b5cf6" }}>
                  Print-Ready Back
                </button>
              )}
            </div>

            {/* Instruction sheet preview */}
            <details style={{ fontSize: "0.8rem" }}>
              <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--color-text-muted)" }}>View Instruction Sheet</summary>
              <pre style={{ marginTop: 8, padding: 12, background: "rgba(0,0,0,0.03)", borderRadius: 6, fontSize: "0.72rem", whiteSpace: "pre-wrap", maxHeight: 200, overflow: "auto" }}>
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
