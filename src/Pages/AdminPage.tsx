import { Link } from "react-router-dom";
import SiteNav from "../Components/SiteNav";
import { useCurrentRole } from "../lib/useRole";

// Halaman ini dibungkus <ProtectedRoute roles={["pengurus","admin"]}> di App.tsx,
// jadi tidak ada lagi kode akses yang tertanam di bundle JavaScript.
export default function AdminPage() {
  const { role } = useCurrentRole();

  return (
    <div className="hub-page">
      <SiteNav />
      <main className="resource-wrap upload-page">
        <header className="resource-header">
          <p className="eyebrow">GARY COMMUNITY / PENGURUS</p>
          <h1>Admin GARY</h1>
          <p>Kelola materi komunitas dan koleksi game GARY.</p>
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
          {role === "admin" && (
            <Link className="upload-form admin-action" to="/admin/users">
              <span className="resource-category">ADMIN</span>
              <h2>Kelola pengguna</h2>
              <p>Atur role member, pengurus, dan admin.</p>
            </Link>
          )}
        </section>

        <Link className="text-button" to="/">← Kembali ke beranda</Link>
      </main>
    </div>
  );
}
