import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SiteNav from "../Components/SiteNav";
import { supabase } from "../lib/supabase";
import type { AuditLog } from "../types/content";

const ACTIONS = ["", "login", "login_failed", "logout", "insert", "update", "delete", "role_change", "update_pii", "decrypt_pii"];

export default function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [action, setAction] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    let query = supabase
      .from("audit_logs")
      .select("id,created_at,actor_email,action,target_table,target_id,detail")
      .order("created_at", { ascending: false })
      .limit(200);
    if (action) query = query.eq("action", action);
    const { data, error: fetchError } = await query;
    setLoading(false);
    if (fetchError) {
      setError(`Log tidak dapat dimuat: ${fetchError.message}`);
      return;
    }
    setError("");
    setLogs((data ?? []) as AuditLog[]);
  }, [action]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="hub-page">
      <SiteNav />
      <main className="resource-wrap upload-page">
        <header className="resource-header">
          <p className="eyebrow">GARY COMMUNITY / KEAMANAN</p>
          <h1>Audit log</h1>
          <p>200 aktivitas terbaru. Log bersifat append-only dan hanya bisa dibaca admin.</p>
        </header>

        <div className="audit-toolbar">
          <label>
            Filter aksi{" "}
            <select value={action} onChange={(e) => setAction(e.target.value)}>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>{a || "semua"}</option>
              ))}
            </select>
          </label>
          <button className="outline-button" type="button" onClick={() => void load()}>Muat ulang</button>
        </div>

        {error && <div className="error-notice">{error}</div>}
        {loading ? (
          <div className="notice">Memuat log…</div>
        ) : logs.length === 0 ? (
          <div className="notice">Belum ada aktivitas yang cocok dengan filter ini.</div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Target</th><th>Detail</th></tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td>{new Date(log.created_at).toLocaleString("id-ID")}</td>
                    <td>{log.actor_email ?? "-"}</td>
                    <td>{log.action}</td>
                    <td>{log.target_table ?? "-"}</td>
                    <td><code>{Object.keys(log.detail).length ? JSON.stringify(log.detail) : "-"}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Link className="text-button" to="/admin">← Kembali ke admin</Link>
      </main>
    </div>
  );
}
