import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useCurrentRole, type Role } from "../lib/useRole";
import ForbiddenPage from "../Pages/ForbiddenPage";

type Props = {
  /** Role yang boleh mengakses halaman ini. */
  roles: Role[];
  children: ReactNode;
};

/**
 * Penjaga halaman berbasis role (RBAC).
 *  - belum login            -> redirect ke /login (dengan asal halaman)
 *  - login tapi role kurang -> tampilkan halaman 403
 *  - role sesuai            -> tampilkan halaman
 */
export default function ProtectedRoute({ roles, children }: Props) {
  const { loading, userId, role } = useCurrentRole();
  const location = useLocation();

  if (loading) {
    return (
      <div className="authz-center" role="status">
        Memeriksa akses...
      </div>
    );
  }

  if (!userId) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  if (!role || !roles.includes(role)) {
    return <ForbiddenPage />;
  }

  return <>{children}</>;
}
