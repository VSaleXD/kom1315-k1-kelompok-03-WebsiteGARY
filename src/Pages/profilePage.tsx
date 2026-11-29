import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export default function ProfilePage() {
  const [nim, setNim] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function callFunction(action: "get" | "save", value?: string) {
    if (!supabase) throw new Error("Supabase belum dikonfigurasi");
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) throw new Error("Silakan login terlebih dahulu");

    const { data, error } = await supabase.functions.invoke("secure-profile", {
      body: action === "get" ? { action } : { action, nim: value },
    });
    if (error) throw error;
    return data;
  }

  useEffect(() => {
    callFunction("get")
      .then((data) => setNim(data.nim ?? ""))
      .catch((e) => setMessage(e.message ?? "Gagal memuat profil"))
      .finally(() => setLoading(false));
  }, []);

  async function save() {
    setSaving(true); setMessage("");
    try {
      await callFunction("save", nim);
      setMessage("NIM berhasil disimpan.");
    } catch (e: any) {
      setMessage(e.message ?? "Gagal menyimpan NIM");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <main>Memuat profil...</main>;

  return (
    <main className="mx-auto max-w-xl p-6">
      <h1>Profil</h1>
      <label htmlFor="nim">NIM</label>
      <input id="nim" type="text" inputMode="numeric" value={nim}
        onChange={(e) => setNim(e.target.value)} maxLength={15} />
      <button type="button" onClick={save} disabled={saving}>
        {saving ? "Menyimpan..." : "Simpan NIM"}
      </button>
      {message && <p role="status">{message}</p>}
    </main>
  );
}
