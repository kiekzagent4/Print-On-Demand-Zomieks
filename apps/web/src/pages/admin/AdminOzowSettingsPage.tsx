import React, { useState, useEffect } from "react";
import { API_BASE } from "../../lib/api";

export function AdminOzowSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [settings, setSettings] = useState({
    ozow_site_code: "",
    ozow_private_key: "",
    ozow_api_key: "",
    ozow_is_test: true,
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_BASE}/admin/settings/ozow`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data) {
        setSettings({
          ozow_site_code: data.ozow_site_code || "",
          ozow_private_key: data.ozow_private_key || "",
          ozow_api_key: data.ozow_api_key || "",
          ozow_is_test: data.ozow_is_test ?? true,
        });
      }
    } catch (err) {
      console.error("Failed to load Ozow settings", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_BASE}/admin/settings/ozow`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(settings)
      });
      if (!res.ok) throw new Error("Failed to save");
      setMessage("Settings saved successfully.");
    } catch (err) {
      console.error("Failed to save Ozow settings", err);
      setMessage("Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-6">Loading...</div>;
  }

  return (
    <div className="p-6 max-w-2xl">
      <h1 className="text-2xl font-bold mb-6 text-gray-900">Ozow Payment Settings</h1>
      
      {message && (
        <div className={`p-4 mb-4 rounded-md ${message.includes("success") ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
          {message}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4 bg-white p-6 shadow rounded-md">
        <div>
          <label className="block text-sm font-medium text-gray-700">Ozow Site Code</label>
          <input
            type="text"
            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2 border"
            value={settings.ozow_site_code}
            onChange={(e) => setSettings({ ...settings, ozow_site_code: e.target.value })}
            placeholder="e.g. TST-SIT-0000"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">Ozow Private Key</label>
          <input
            type="password"
            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2 border"
            value={settings.ozow_private_key}
            onChange={(e) => setSettings({ ...settings, ozow_private_key: e.target.value })}
            placeholder="Your Ozow Private Key"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">Ozow API Key</label>
          <input
            type="password"
            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2 border"
            value={settings.ozow_api_key}
            onChange={(e) => setSettings({ ...settings, ozow_api_key: e.target.value })}
            placeholder="Your Ozow API Key"
          />
        </div>
        <div className="flex items-center">
          <input
            type="checkbox"
            id="ozow_is_test"
            className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 rounded"
            checked={settings.ozow_is_test}
            onChange={(e) => setSettings({ ...settings, ozow_is_test: e.target.checked })}
          />
          <label htmlFor="ozow_is_test" className="ml-2 block text-sm text-gray-900">
            Use Test Mode
          </label>
        </div>
        
        <div className="pt-4">
          <button
            type="submit"
            disabled={saving}
            className="bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}