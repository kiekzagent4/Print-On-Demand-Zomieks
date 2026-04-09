import { useState, useEffect, useCallback } from "react";
import { API_BASE, authFetch } from "../../lib/api";

type AdminUser = {
  id: string;
  email: string;
  name: string;
  created_at: string;
};

export function AdminAdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formEmail, setFormEmail] = useState("");
  const [formName, setFormName] = useState("");
  const [formPassphrase, setFormPassphrase] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await authFetch(`${API_BASE}/admin/admin-users`);
      const data = await res.json();
      setUsers(data.users || []);
    } catch {
      setMessage("Failed to load admin users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const resetForm = () => {
    setFormEmail("");
    setFormName("");
    setFormPassphrase("");
    setEditingId(null);
    setShowForm(false);
  };

  const handleCreate = async () => {
    if (!formEmail.trim() || !formPassphrase.trim()) {
      setMessage("Email and passphrase are required.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(formEmail.trim())) {
      setMessage("Please enter a valid email address.");
      return;
    }
    if (formPassphrase.trim().length < 12) {
      setMessage("Passphrase must be at least 12 characters for admin accounts.");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const res = await authFetch(`${API_BASE}/admin/admin-users`, {
        method: "POST",
        body: JSON.stringify({ email: formEmail, passphrase: formPassphrase, name: formName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create admin");
      setMessage("Admin user created successfully.");
      resetForm();
      fetchUsers();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to create admin user.");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!editingId) return;
    setSaving(true);
    setMessage("");
    try {
      const body: Record<string, string> = {};
      if (formEmail.trim()) body.email = formEmail;
      if (formName.trim()) body.name = formName;
      if (formPassphrase.trim()) body.passphrase = formPassphrase;

      const res = await authFetch(`${API_BASE}/admin/admin-users/${editingId}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update admin");
      setMessage("Admin user updated successfully.");
      resetForm();
      fetchUsers();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to update admin user.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, email: string) => {
    if (!confirm(`Delete admin user ${email}? This cannot be undone.`)) return;
    setMessage("");
    try {
      const res = await authFetch(`${API_BASE}/admin/admin-users/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete admin");
      setMessage("Admin user deleted.");
      fetchUsers();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to delete admin user.");
    }
  };

  const startEdit = (user: AdminUser) => {
    setEditingId(user.id);
    setFormEmail(user.email);
    setFormName(user.name || "");
    setFormPassphrase("");
    setShowForm(true);
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
        <div className="spinner" />
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Admin Users</h1>
        <p className="page-header__subtitle">
          Manage admin accounts that can access the admin panel.
        </p>
      </div>

      {message && (
        <div style={{
          padding: "var(--space-3) var(--space-4)", marginBottom: "var(--space-4)",
          borderRadius: "var(--radius-md)", fontSize: "0.88rem", fontWeight: 500,
          background: message.includes("success") || message.includes("deleted") ? "var(--color-success-light)" : "var(--color-danger-light)",
          color: message.includes("success") || message.includes("deleted") ? "var(--color-success)" : "var(--color-danger)",
        }}>
          {message}
        </div>
      )}

      {/* User list */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 600, margin: 0 }}>
            {users.length} Admin{users.length !== 1 ? "s" : ""}
          </h2>
          <button
            className="btn"
            onClick={() => { resetForm(); setShowForm(true); }}
          >
            + Add Admin
          </button>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9rem" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid var(--color-border-light)" }}>
                <th style={{ padding: "var(--space-3)", textAlign: "left", fontWeight: 600 }}>Name</th>
                <th style={{ padding: "var(--space-3)", textAlign: "left", fontWeight: 600 }}>Email</th>
                <th style={{ padding: "var(--space-3)", textAlign: "left", fontWeight: 600 }}>Created</th>
                <th style={{ padding: "var(--space-3)", textAlign: "right", fontWeight: 600 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} style={{ borderBottom: "1px solid var(--color-border-light)" }}>
                  <td style={{ padding: "var(--space-3)" }}>
                    <div style={{ fontWeight: 500 }}>{user.name || "Admin"}</div>
                    <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>{user.id.slice(0, 8)}...</div>
                  </td>
                  <td style={{ padding: "var(--space-3)" }}>{user.email}</td>
                  <td style={{ padding: "var(--space-3)", color: "var(--color-text-muted)" }}>
                    {user.created_at ? new Date(user.created_at).toLocaleDateString() : "—"}
                  </td>
                  <td style={{ padding: "var(--space-3)", textAlign: "right" }}>
                    <div style={{ display: "flex", gap: "var(--space-2)", justifyContent: "flex-end" }}>
                      <button
                        className="btn btn--secondary"
                        style={{ fontSize: "0.8rem", padding: "var(--space-1) var(--space-3)" }}
                        onClick={() => startEdit(user)}
                      >
                        Edit
                      </button>
                      <button
                        className="btn"
                        style={{
                          fontSize: "0.8rem", padding: "var(--space-1) var(--space-3)",
                          background: "var(--color-danger)", color: "#fff",
                        }}
                        onClick={() => handleDelete(user.id, user.email)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ padding: "var(--space-6)", textAlign: "center", color: "var(--color-text-muted)" }}>
                    No admin users found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit form */}
      {showForm && (
        <div className="card" style={{ maxWidth: 500 }}>
          <h3 style={{ fontSize: "1rem", fontWeight: 600, marginBottom: "var(--space-4)" }}>
            {editingId ? "Edit Admin User" : "Add New Admin User"}
          </h3>

          <div className="form-group" style={{ marginBottom: "var(--space-3)" }}>
            <label className="form-label">Name</label>
            <input
              type="text"
              className="form-input"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="Admin name"
            />
          </div>

          <div className="form-group" style={{ marginBottom: "var(--space-3)" }}>
            <label className="form-label">Email</label>
            <input
              type="email"
              className="form-input"
              value={formEmail}
              onChange={(e) => setFormEmail(e.target.value)}
              placeholder="admin@example.com"
            />
          </div>

          <div className="form-group" style={{ marginBottom: "var(--space-4)" }}>
            <label className="form-label">
              Passphrase {editingId && <span style={{ fontWeight: 400, color: "var(--color-text-muted)" }}>(leave blank to keep current)</span>}
            </label>
            <input
              type="password"
              className="form-input"
              value={formPassphrase}
              onChange={(e) => setFormPassphrase(e.target.value)}
              placeholder={editingId ? "Leave blank to keep current" : "Min 8 characters"}
              autoComplete="new-password"
            />
          </div>

          <div style={{ display: "flex", gap: "var(--space-3)" }}>
            <button
              className="btn"
              disabled={saving}
              onClick={editingId ? handleUpdate : handleCreate}
            >
              {saving ? "Saving..." : editingId ? "Update Admin" : "Create Admin"}
            </button>
            <button
              className="btn btn--secondary"
              onClick={resetForm}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  );
}
