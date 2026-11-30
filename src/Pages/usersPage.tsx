import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SiteNav from "../Components/SiteNav";
import { useAuth } from "../Context/AuthContext";
import { supabase } from "../lib/supabase";
import type { Profile, Role } from "../types/content";

const ROLES: Role[] = ["member", "pengurus", "admin"];
type Revealed = { nim: string; phone: string };

export default function UsersPage() {
  const { profile: me } = useAuth();
  const [users, setUsers] = useState<Profile[]>([]);
  const [revealed, setRevealed] = useState<Record<string, Revealed>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    if (!supabase) return;
    const { data, error: fetchError } = await supabase
      .from("profiles")
      .select("id,email,full_name,role,created_at")
      .order("created_at", { ascending: false });
    if (fetchError) setError(`Daftar pengguna tidak dapat dimuat: ${fetchError.message}`);
    else setUsers((data ?? []) as Profile[]);
  }

  useEffect(() => {
    void load();
  }, []);

  async function changeRole(user: Profile, role: Role) {
    if (!supabase) return;
    setError("");
    setMessage("");
    const { error: rpcError } = await supabase.rpc("set_user_role", { p_user: user.id, p_role: role });
    if (rpcError) {
      setError(`Role gagal diubah: ${rpcError.message}`);
      return;
    }
    setMessage(`Role ${user.email} diubah menjadi ${role}.`);
    await load();
  }

  async function reveal(user: Profile) {
    if (!supabase) return;
    setError("");
    const { data, error: fnError } = await supabase.functions.invoke("secure-profile", {
      body: { action: "get", userId: user.id },
    });
    if (fnError || data?.error) {
      setError("Data sensitif tidak dapat didekripsi.");
      return;
    }
    setRevealed((prev) => ({ ...prev, [user.id]: data as Revealed }));
  }

  return (
    <div className="hub-page">
      <SiteNav />
      <main className="resource-wrap upload-page">
        <header className="resource-header">
          <p className="eyebrow">GARY COMMUNITY / KEAMANAN</p>
          <h1>Kelola pengguna</h1>
          <p>Ubah role akun. Setiap dekripsi data sensitif dicatat di audit log.</p>
        </header>
        {error && <div className="error-notice">{error}</div>}
        {message && <div className="notice">{message}</div>}
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>Email</th><th>Nama</th><th>Role</th><th>Data sensitif</th></tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.email}</td>
                  <td>{user.full_name || "-"}</td>
                  <td>
                    <select
                      value={user.role}
                      disabled={user.id === me?.id}
                      onChange={(e) => void changeRole(user, e.target.value as Role)}
                    >
                      {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </td>
                  <td>
                    {revealed[user.id] ? (
                      <code>NIM: {revealed[user.id].nim || "-"} · HP: {revealed[user.id].phone || "-"}</code>
                    ) : (
                      <button className="outline-button" type="button" onClick={() => void reveal(user)}>Dekripsi</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Link className="text-button" to="/admin">← Kembali ke admin</Link>
      </main>
    </div>
  );
}
