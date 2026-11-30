import { Link, useNavigate } from "react-router-dom";
import logo from "../../Assets/Images/gary_logo.png";
import { useAuth } from "../Context/AuthContext";

export default function SiteNav() {
  const { session, role, signOut } = useAuth();
  const navigate = useNavigate();
  const isStaff = role === "pengurus" || role === "admin";

  async function logout() {
    await signOut();
    navigate("/");
  }

  return (
    <nav className="site-nav">
      <Link className="brand-button" to="/">
        <img src={logo} alt="GARY" />
        <span>GARY</span>
      </Link>
      <div className="nav-links">
        <Link className="nav-link" to="/game-hub">Game Hub</Link>
        <Link className="nav-link" to="/materi">Materi</Link>
        {/* <Link className="nav-link" to="/dokumentasi">Dokumentasi</Link> */}
      </div>
            <div className="nav-auth">
        {session ? (
          <>
            {isStaff && <Link className="nav-link" to="/admin">Admin</Link>}
            <Link className="nav-link" to="/profil">Profil</Link>
            <button className="nav-link" type="button" onClick={() => void logout()}>Keluar</button>
          </>
        ) : (
          <Link className="nav-link" to="/login">Masuk</Link>
        )}
      </div>
    </nav>
  );
}
