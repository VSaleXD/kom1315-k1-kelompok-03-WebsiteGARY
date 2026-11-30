import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import SiteNav from "../Components/SiteNav";
import { useAuth } from "../Context/AuthContext";

const MIN_PASSWORD = 10;

export default function RegisterPage() {
  const { session, signUp } = useAuth();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  if (session) return <Navigate to="/profil" replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const fullName = String(data.get("full_name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    setError("");
    setMessage("");
    if (password.length < MIN_PASSWORD || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setError(`Password minimal ${MIN_PASSWORD} karakter dan mengandung huruf serta angka.`);
      return;
    }
    if (password !== String(data.get("confirm") ?? "")) {
      setError("Konfirmasi password tidak sama.");
      return;
    }
    setBusy(true);
    const result = await signUp(email, password, fullName);
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.needsConfirmation) {
      setMessage("Pendaftaran berhasil. Cek email kamu untuk konfirmasi, lalu masuk.");
      form.reset();
    }
  }

  return (
    <div className="hub-page">
      <SiteNav />
      <main className="resource-wrap upload-page">
        <header className="resource-header">
          <p className="eyebrow">GARY COMMUNITY</p>
          <h1>Daftar</h1>
          <p>Akun baru otomatis berperan sebagai member.</p>
        </header>
        <form className="access-form upload-form" onSubmit={submit}>
          <input name="full_name" placeholder="Nama lengkap" autoComplete="name" required />
          <input name="email" type="email" placeholder="Email" autoComplete="email" required />
          <input name="password" type="password" placeholder={`Password (min. ${MIN_PASSWORD} karakter)`} autoComplete="new-password" required />
          <input name="confirm" type="password" placeholder="Ulangi password" autoComplete="new-password" required />
          <button className="green-button" type="submit" disabled={busy}>{busy ? "Mendaftarkan…" : "Buat akun"}</button>
          {error && <div className="error-notice">{error}</div>}
          {message && <div className="notice">{message}</div>}
        </form>
        <Link className="text-button" to="/login">Sudah punya akun? Masuk</Link>
      </main>
    </div>
  );
}
