import { useState, useEffect } from "react";
import { API_BASE } from "../../lib/api";

export default function PartnerProfilePage() {
  const [profile, setProfile] = useState<{
    logoUrl: string | null; bannerUrl: string | null; description: string | null;
    shortBio: string | null; locationCity: string | null; locationProvince: string | null;
    websiteUrl: string | null; qualityTier: string; profileCompleted: boolean;
    avgRating: number; reviewCount: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    description: "", shortBio: "", locationCity: "", locationProvince: "",
    websiteUrl: "", qualityTier: "standard",
  });
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    fetch(`${API_BASE}/partner/profile/public`, { credentials: "include" })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (data?.profile) {
          setProfile(data.profile);
          setForm({
            description: data.profile.description || "",
            shortBio: data.profile.shortBio || "",
            locationCity: data.profile.locationCity || "",
            locationProvince: data.profile.locationProvince || "",
            websiteUrl: data.profile.websiteUrl || "",
            qualityTier: data.profile.qualityTier || "standard",
          });
        }
      });
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSuccessMsg("");
    try {
      const res = await fetch(`${API_BASE}/partner/profile/public`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          description: form.description || null,
          shortBio: form.shortBio || null,
          locationCity: form.locationCity || null,
          locationProvince: form.locationProvince || null,
          websiteUrl: form.websiteUrl || null,
          qualityTier: form.qualityTier,
          logoUrl: profile?.logoUrl || null,
        }),
      });
      if (res.ok) {
        setSuccessMsg("Profile saved successfully!");
        const data = await res.json();
        if (profile) setProfile({ ...profile, profileCompleted: data.profileCompleted });
      }
    } catch (err) {
      console.error("Failed to save profile:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch(`${API_BASE}/partner/assets`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        if (data.url && profile) {
          setProfile({ ...profile, logoUrl: data.url });
        }
      }
    } catch (err) {
      console.error("Logo upload failed:", err);
    }
  };

  if (!profile) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Public Profile</h1>
        <p className="text-gray-500 mt-1">This is how sellers see your printing company when choosing a supplier.</p>
      </div>

      {successMsg && (
        <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-lg text-sm">
          {successMsg}
        </div>
      )}

      {/* Logo Upload */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Company Logo</h2>
        <div className="flex items-center gap-4">
          {profile.logoUrl ? (
            <img src={`${API_BASE}${profile.logoUrl}`} alt="Logo" className="w-20 h-20 rounded-lg object-cover border" />
          ) : (
            <div className="w-20 h-20 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 text-2xl font-bold border">
              ?
            </div>
          )}
          <div>
            <label className="cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors">
              Upload Logo
              <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
            </label>
            <p className="text-xs text-gray-400 mt-2">Recommended: 200x200px, PNG or JPG</p>
          </div>
        </div>
      </div>

      {/* Profile Details */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <h2 className="text-lg font-semibold text-gray-900">About Your Company</h2>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Short Bio (tagline)</label>
          <input
            type="text"
            value={form.shortBio}
            onChange={(e) => setForm({ ...form, shortBio: e.target.value })}
            placeholder="e.g. Premium quality printing in Cape Town"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            maxLength={200}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Tell sellers about your printing capabilities, quality, and what makes you different..."
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm h-32 resize-none"
            maxLength={2000}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
            <input
              type="text"
              value={form.locationCity}
              onChange={(e) => setForm({ ...form, locationCity: e.target.value })}
              placeholder="e.g. Cape Town"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Province</label>
            <input
              type="text"
              value={form.locationProvince}
              onChange={(e) => setForm({ ...form, locationProvince: e.target.value })}
              placeholder="e.g. Western Cape"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Website URL</label>
          <input
            type="url"
            value={form.websiteUrl}
            onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })}
            placeholder="https://yourcompany.co.za"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Quality Tier</label>
          <select
            value={form.qualityTier}
            onChange={(e) => setForm({ ...form, qualityTier: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
          >
            <option value="budget">Budget - Affordable, standard quality</option>
            <option value="standard">Standard - Good quality, competitive pricing</option>
            <option value="premium">Premium - Top quality materials and finishes</option>
          </select>
        </div>
      </div>

      {/* Stats */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-3">Your Stats</h2>
        <div className="flex gap-6 text-sm">
          <div>
            <span className="text-gray-500">Rating:</span>
            <span className="ml-1 font-medium">{profile.avgRating.toFixed(1)} / 5</span>
          </div>
          <div>
            <span className="text-gray-500">Reviews:</span>
            <span className="ml-1 font-medium">{profile.reviewCount}</span>
          </div>
        </div>
      </div>

      <button
        onClick={handleSave}
        disabled={saving}
        className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-medium py-3 px-6 rounded-lg transition-colors"
      >
        {saving ? "Saving..." : "Save Profile"}
      </button>
    </div>
  );
}
