import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./Context/AuthContext";
import ProtectedRoute from "./Components/protectedRoute";
import LandingPage from "./Pages/landingPage";
import GaryGameHub from "./Pages/garyGameHub";
import ResourcePage from "./Pages/ResourcePage";
import UploadPage from "./Pages/uploadPage";
import AdminPage from "./Pages/AdminPage";
import LoginPage from "./Pages/loginPage";
import RegisterPage from "./Pages/registerPage";
import ProfilePage from "./Pages/profilePage";
import UsersPage from "./Pages/usersPage";
import AuditLogPage from "./Pages/auditLogPage";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/game-hub" element={<GaryGameHub />} />
          <Route path="/materi" element={<ResourcePage kind="material" title="Materi GARY" intro="Belajar game development bersama komunitas GARY." />} />
          <Route path="/dokumentasi" element={<ResourcePage kind="documentation" title="Dokumentasi GARY" intro="Panduan dan catatan teknis untuk membuat game bersama." />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/profil" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/upload" element={<ProtectedRoute roles={["pengurus", "admin"]}><UploadPage /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute roles={["pengurus", "admin"]}><AdminPage /></ProtectedRoute>} />
          <Route path="/admin/users" element={<ProtectedRoute roles={["admin"]}><UsersPage /></ProtectedRoute>} />
          <Route path="/admin/audit" element={<ProtectedRoute roles={["admin"]}><AuditLogPage /></ProtectedRoute>} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
