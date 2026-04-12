import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../../lib/api";

interface PartnerTemplate {
  id: string;
  baseTemplateId: string | null;
  baseTemplateName: string | null;
  name: string;
  description: string | null;
  category: string;
  partnerPrice: number;
  shippingPrice: number;
  estimatedDays: number;
  isActive: boolean;
  isApproved: boolean;
  qualityNotes: string | null;
  viewCount: number;
  colorCount: number;
  sizeCount: number;
  createdAt: string;
}

interface AdminTemplate {
  id: string;
  name: string;
  description: string | null;
  basePriceZar: number | null;
  category?: string;
}

export default function PartnerTemplatesPage() {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<PartnerTemplate[]>([]);
  const [adminTemplates, setAdminTemplates] = useState<AdminTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [form, setForm] = useState({
    baseTemplateId: "",
    name: "",
    description: "",
    partnerPrice: "",
    shippingPrice: "80",
    estimatedDays: "5",
    qualityNotes: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const fetchTemplates = async () => {
    try {
      const [partnerRes, adminRes] = await Promise.all([
        fetch(`${API_BASE}/partner/templates`, { credentials: "include" }),
        fetch(`${API_BASE}/seller/templates`, { credentials: "include" }),
      ]);
      if (partnerRes.ok) {
        const data = await partnerRes.json();
        setTemplates(data.templates || []);
      }
      if (adminRes.ok) {
        const data = await adminRes.json();
        setAdminTemplates(data.templates || []);
      }
    } catch (err) {
      console.error("Failed to load templates:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchTemplates(); }, []);

  const handleAdd = async () => {
    if (!form.name || !form.partnerPrice) {
      setError("Name and price are required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/partner/templates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          baseTemplateId: form.baseTemplateId || undefined,
          name: form.name,
          description: form.description || undefined,
          partnerPrice: parseFloat(form.partnerPrice),
          shippingPrice: parseFloat(form.shippingPrice) || 80,
          estimatedDays: parseInt(form.estimatedDays) || 5,
          qualityNotes: form.qualityNotes || undefined,
        }),
      });
      if (res.ok) {
        setShowAddForm(false);
        setForm({ baseTemplateId: "", name: "", description: "", partnerPrice: "", shippingPrice: "80", estimatedDays: "5", qualityNotes: "" });
        await fetchTemplates();
      } else {
        const err = await res.json();
        setError(err.error || "Failed to create template.");
      }
    } catch {
      setError("Network error.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (id: string, isActive: boolean) => {
    await fetch(`${API_BASE}/partner/templates/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ isActive: !isActive }),
    });
    await fetchTemplates();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Product Offerings</h1>
          <p className="text-gray-500 mt-1">Manage which products you offer and at what price.</p>
        </div>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2 rounded-lg"
        >
          {showAddForm ? "Cancel" : "+ Add Offering"}
        </button>
      </div>

      {/* Add Form */}
      {showAddForm && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <h3 className="font-semibold text-gray-900">New Product Offering</h3>

          {error && <div className="bg-red-50 border border-red-200 text-red-800 px-3 py-2 rounded text-sm">{error}</div>}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Base Product (optional)</label>
            <select
              value={form.baseTemplateId}
              onChange={(e) => {
                const template = adminTemplates.find((t) => t.id === e.target.value);
                setForm({
                  ...form,
                  baseTemplateId: e.target.value,
                  name: template?.name || form.name,
                });
              }}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            >
              <option value="">-- Select an existing product template --</option>
              {adminTemplates.map((t) => (
                <option key={t.id} value={t.id}>{t.name} {t.basePriceZar ? `(Base: R${t.basePriceZar})` : ""}</option>
              ))}
            </select>
            <p className="text-xs text-gray-400 mt-1">Select a base product to inherit its views, colors, and sizes. Leave empty to create a fully custom offering.</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Offering Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Premium T-Shirt"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Your Price (ZAR)</label>
              <input
                type="number"
                value={form.partnerPrice}
                onChange={(e) => setForm({ ...form, partnerPrice: e.target.value })}
                placeholder="250"
                min="1"
                max="50000"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Shipping Price (ZAR)</label>
              <input
                type="number"
                value={form.shippingPrice}
                onChange={(e) => setForm({ ...form, shippingPrice: e.target.value })}
                placeholder="80"
                min="0"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Estimated Delivery (days)</label>
              <input
                type="number"
                value={form.estimatedDays}
                onChange={(e) => setForm({ ...form, estimatedDays: e.target.value })}
                placeholder="5"
                min="1"
                max="60"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description (optional)</label>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe what makes this offering special..."
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm h-20 resize-none"
            />
          </div>

          <button
            onClick={handleAdd}
            disabled={saving}
            className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-sm font-medium px-6 py-2 rounded-lg"
          >
            {saving ? "Creating..." : "Create Offering"}
          </button>
        </div>
      )}

      {/* Template List */}
      {templates.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-gray-200">
          <p className="text-gray-500 text-lg">No product offerings yet</p>
          <p className="text-gray-400 text-sm mt-1">Click "+ Add Offering" to start listing your products for sellers.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {templates.map((t) => (
            <div key={t.id} className={`bg-white rounded-xl border p-5 ${t.isActive ? "border-gray-200" : "border-gray-100 opacity-60"}`}>
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-gray-900">{t.name}</h3>
                    {t.isApproved ? (
                      <span className="bg-green-100 text-green-800 text-xs px-2 py-0.5 rounded-full">Approved</span>
                    ) : (
                      <span className="bg-yellow-100 text-yellow-800 text-xs px-2 py-0.5 rounded-full">Pending Approval</span>
                    )}
                    {!t.isActive && <span className="bg-gray-100 text-gray-600 text-xs px-2 py-0.5 rounded-full">Inactive</span>}
                  </div>
                  {t.baseTemplateName && <p className="text-xs text-gray-400 mb-1">Based on: {t.baseTemplateName}</p>}
                  {t.description && <p className="text-sm text-gray-500">{t.description}</p>}
                  <div className="flex gap-4 mt-2 text-sm text-gray-500">
                    <span>Price: <strong className="text-gray-900">R{t.partnerPrice}</strong></span>
                    <span>Shipping: <strong className="text-gray-900">R{t.shippingPrice}</strong></span>
                    <span>Delivery: <strong className="text-gray-900">{t.estimatedDays} days</strong></span>
                    <span>{t.viewCount} views, {t.colorCount} colors, {t.sizeCount} sizes</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => navigate(`/partner/dashboard/templates/${t.id}/edit`)}
                    className="text-sm px-3 py-1 rounded-lg border border-indigo-200 text-indigo-600 hover:bg-indigo-50"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleToggleActive(t.id, t.isActive)}
                    className={`text-sm px-3 py-1 rounded-lg border ${
                      t.isActive ? "border-red-200 text-red-600 hover:bg-red-50" : "border-green-200 text-green-600 hover:bg-green-50"
                    }`}
                  >
                    {t.isActive ? "Deactivate" : "Activate"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
