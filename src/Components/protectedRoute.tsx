import type { ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import SiteNav from "./SiteNav";
import { useAuth } from "../Context/AuthContext";
import type { Role } from "../types/content";

type Props = { roles?: Role[]; children: ReactNode };

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="hub-page">
      <SiteNav />
      <main className="resource-wrap upload-page">{children}</main>
    </div>
  );
}

export default function ProtectedRoute({ roles, children }: Props) {
  const { session, role, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <Shell>
        <div className="notice">Memuat sesi…</div>
      </Shell>
    );
  }
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (roles && (!role || !roles.includes(role))) {
    return (
      <Shell>
        <header className="resource-header">
          <h1>403</h1>
          <p>Akses ditolak. Role kamu ({role ?? "tidak diketahui"}) tidak punya izin untuk halaman ini.</p>
        </header>
        <div className="error-notice">Halaman ini hanya untuk: {roles.join(", ")}.</div>
        <Link className="text-button" to="/">← Kembali ke halaman utama</Link>
      </Shell>
    );
  }
  return <>{children}</>;
}
