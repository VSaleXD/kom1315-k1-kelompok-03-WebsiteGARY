import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import SiteNav from "../Components/SiteNav";
import { useAuth } from "../Context/AuthContext";
import { supabase } from "../lib/supabase";

export default function ProfilePage() {
  const { profile } = useAuth();
  const [nim, setNim] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.functions.invoke("secure-profile", { body: { action: "get" } }).then(({ data, error: fnError }) => {
      if (fnError) {
        setError("Data sensitif belum dapat dimuat. Pastikan Edge Function secure-profile sudah di-deploy.");
        return;
      }
      setNim(data?.nim ?? "");
      setPhone(data?.phone ?? "");
    });
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    setMessage("");
    const { data, error: fnError } = await supabase.functions.invoke("secure-profile", {
      body: { action: "save", nim: nim.trim(), phone: phone.trim() },
    });
    setBusy(false);
    if (fnError || data?.error) {
      setError(data?.error ?? "Gagal menyimpan data.");
      return;
    }
    setMessage("Tersimpan. Data dienkripsi AES-256-GCM sebelum masuk database.");
  }

  return (
    <div className="hub-page">
      <SiteNav />
      <main className="resource-wrap upload-page">
        <header className="resource-header">
          <p className="eyebrow">GARY COMMUNITY</p>
          <h1>Profil</h1>
          <p>{profile?.full_name || profile?.email} · role: {profile?.role}</p>
        </header>
        <form className="upload-form access-form" onSubmit={save}>
          <h2>Data pribadi</h2>
          <p>NIM dan nomor HP dienkripsi menggunakan AES-256-GCM sebelum disimpan ke database. Data hanya dapat diakses melalui proses autentikasi dan kebijakan akses yang berlaku.</p>
          <input value={nim} onChange={(e) => setNim(e.target.value)} placeholder="NIM" autoComplete="off" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Nomor HP, contoh: +628123456789" autoComplete="tel" />
          <button className="green-button" type="submit" disabled={busy}>{busy ? "Menyimpan…" : "Simpan"}</button>
          {error && <div className="error-notice">{error}</div>}
          {message && <div className="notice">{message}</div>}
        </form>
        <Link className="text-button" to="/">← Kembali ke beranda</Link>
      </main>
    </div>
  );
}