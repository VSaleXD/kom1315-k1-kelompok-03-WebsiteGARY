import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SiteNav from "../Components/SiteNav";
import { supabase } from "../lib/supabase";
import { useCurrentRole, type Role } from "../lib/useRole";
import "../Style/authz.css";

type UserRow = {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  created_at: string;
};

const ROLES: Role[] = ["member", "pengurus", "admin"];

export default function UsersPage() {
  const { userId: myId } = useCurrentRole();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [draft, setDraft] = useState<Record<string, Role>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadUsers = useCallback(async () => {
    if (!supabase) {
      setError("Supabase belum terhubung. Periksa konfigurasi .env.local.");
      setLoading(false);
      return;
    }
    // Sengaja tidak mengambil nim_enc / phone_enc: halaman ini tidak butuh data sensitif.
    const { data, error: fetchError } = await supabase
      .from("profiles")
      .select("id, email, full_name, role, created_at")
      .order("created_at", { ascending: true });
    if (fetchError) {
      setError(`Gagal memuat pengguna: ${fetchError.message}`);
    } else {
      setUsers((data ?? []) as UserRow[]);
      setDraft({});
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  async function saveRole(user: UserRow) {
    const newRole = draft[user.id];
    if (!supabase || !newRole || newRole === user.role) return;
    setError("");
    setMessage("");
    setSavingId(user.id);
    // Hak mengubah role dicek ulang di database (fungsi set_user_role: hanya admin,
    // role valid, dan tidak boleh mengubah role diri sendiri). Perubahan tercatat di audit_logs.
    const { error: rpcError } = await supabase.rpc("set_user_role", {
      p_user: user.id,
      p_role: newRole,
    });
    setSavingId(null);
    if (rpcError) {
      setError(
        rpcError.code === "42501"
          ? "Ditolak: kamu tidak berhak mengubah role."
          : `Gagal mengubah role: ${rpcError.message}`,
      );
      return;
    }
    setMessage(`Role ${user.email} diubah menjadi ${newRole}.`);
    await loadUsers();
  }

  return (
    <div className="hub-page">
      <SiteNav />
      <main className="resource-wrap">
        <header className="resource-header">
          <p className="eyebrow">GARY COMMUNITY / ADMIN</p>
          <h1>Kelola pengguna</h1>
          <p>Atur role akun: member, pengurus, atau admin.</p>
        </header>

        {error && <div className="error-notice">{error}</div>}
        {message && <div className="notice">{message}</div>}

        <div className="users-table-wrap">
          <table className="users-table">
            <thead>
              <tr>
                <th>EMAIL</th>
                <th>NAMA</th>
                <th>ROLE</th>
                <th>UBAH ROLE</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4}>Memuat...</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={4}>Belum ada pengguna.</td></tr>
              ) : (
                users.map((user) => {
                  const isMe = user.id === myId;
                  const selected = draft[user.id] ?? user.role;
                  return (
                    <tr key={user.id}>
                      <td>{user.email}{isMe && " (kamu)"}</td>
                      <td>{user.full_name || "-"}</td>
                      <td><span className={`role-badge ${user.role}`}>{user.role}</span></td>
                      <td>
                        <select
                          value={selected}
                          disabled={isMe}
                          aria-label={`Role untuk ${user.email}`}
                          onChange={(e) => setDraft({ ...draft, [user.id]: e.target.value as Role })}
                        >
                          {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                        </select>{" "}
                        <button
                          className="green-button"
                          type="button"
                          disabled={isMe || selected === user.role || savingId === user.id}
                          onClick={() => void saveRole(user)}
                        >
                          {savingId === user.id ? "Menyimpan..." : "Simpan"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <p className="users-note">Admin tidak dapat mengubah role dirinya sendiri.</p>

        <Link className="text-button" to="/admin">← Kembali ke admin</Link>
      </main>
    </div>
  );
}
