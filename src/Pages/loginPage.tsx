import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import SiteNav from "../Components/SiteNav";
import { useAuth } from "../Context/AuthContext";

function safeRedirect(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

export default function LoginPage() {
  const { session, signIn } = useAuth();
  const location = useLocation();
  const from = safeRedirect((location.state as { from?: string } | null)?.from);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (session) return <Navigate to={from} replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    const message = await signIn(String(data.get("email") ?? "").trim(), String(data.get("password") ?? ""));
    setBusy(false);
    if (message) setError(message);
  }

  return (
    <div className="hub-page">
      <SiteNav />
      <main className="resource-wrap upload-page">
        <header className="resource-header">
          <p className="eyebrow">GARY COMMUNITY</p>
          <h1>Masuk</h1>
        </header>
        <form className="access-form upload-form" onSubmit={submit}>
          <input name="email" type="email" placeholder="Email" autoComplete="email" required />
          <input name="password" type="password" placeholder="Password" autoComplete="current-password" required />
          <button className="green-button" type="submit" disabled={busy}>{busy ? "Memeriksa…" : "Masuk"}</button>
          {error && <div className="error-notice">{error}</div>}
        </form>
        <Link className="text-button" to="/register">Belum punya akun? Daftar</Link>
      </main>
    </div>
  );
}
