import { Link } from "react-router-dom";
import SiteNav from "../Components/SiteNav";
import { useAuth } from "../Context/AuthContext";

export default function AdminPage() {
  const { role, profile } = useAuth();
  const isAdmin = role === "admin";

  return (
    <div className="hub-page">
      <SiteNav />
      <main className="resource-wrap upload-page">
        <header className="resource-header">
          <p className="eyebrow">GARY COMMUNITY / PENGURUS</p>
          <h1>Admin GARY</h1>
          <p>Masuk sebagai {profile?.email} · role: {role}</p>
        </header>

        <section className="admin-actions">
          <Link className="upload-form admin-action" to="/upload?kind=material">
            <span className="resource-category">MATERI</span>
            <h2>Upload materi</h2>
            <p>Tambahkan file PDF, PPT, atau PPTX untuk weekly meet.</p>
          </Link>
          <Link className="upload-form admin-action" to="/upload?kind=documentation">
            <span className="resource-category">DOKUMENTASI</span>
            <h2>Upload dokumentasi</h2>
            <p>Tambahkan dokumentasi dan panduan komunitas.</p>
          </Link>
          <Link className="upload-form admin-action" to="/upload?kind=game">
            <span className="resource-category">GAME HUB</span>
            <h2>Upload game</h2>
            <p>Tambahkan game online beserta thumbnail ke Game Hub.</p>
          </Link>
          {isAdmin && (
            <>
              <Link className="upload-form admin-action" to="/admin/users">
                <span className="resource-category">KEAMANAN</span>
                <h2>Kelola pengguna</h2>
                <p>Atur role akun dan lihat data sensitif (setiap dekripsi tercatat).</p>
              </Link>
              <Link className="upload-form admin-action" to="/admin/audit">
                <span className="resource-category">KEAMANAN</span>
                <h2>Audit log</h2>
                <p>Riwayat login dan aktivitas pengguna.</p>
              </Link>
            </>
          )}
        </section>

        <Link className="text-button" to="/">← Kembali ke beranda</Link>
      </main>
    </div>
  );
}
