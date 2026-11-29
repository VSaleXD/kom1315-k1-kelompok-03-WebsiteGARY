import { Link } from "react-router-dom";
import SiteNav from "../Components/SiteNav";
import "../Style/authz.css";

export default function ForbiddenPage() {
  return (
    <div className="hub-page">
      <SiteNav />
      <main className="resource-wrap">
        <header className="resource-header">
          <p className="eyebrow">ERROR 403</p>
          <h1>Akses ditolak</h1>
          <p>Akun kamu tidak memiliki hak akses untuk membuka halaman ini.</p>
        </header>
        <Link className="green-button authz-back" to="/">Kembali ke beranda</Link>
      </main>
    </div>
  );
}
