
import { BrowserRouter, Route, Routes } from "react-router-dom";
import LandingPage from "./Pages/landingPage";
import GaryGameHub from "./Pages/garyGameHub";
import ResourcePage from "./Pages/ResourcePage";
import UploadPage from "./Pages/uploadPage";
import AdminPage from "./Pages/AdminPage";
import UsersPage from "./Pages/UsersPage";
import ProfilePage from "./Pages/ProfilePage";
import ProtectedRoute from "./Components/ProtectedRoute";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/game-hub" element={<GaryGameHub />} />
        <Route path="/materi" element={<ResourcePage kind="material" title="Materi GARY" intro="Belajar game development bersama komunitas GARY." />} />
        <Route path="/dokumentasi" element={<ResourcePage kind="documentation" title="Dokumentasi GARY" intro="Panduan dan catatan teknis untuk membuat game bersama." />} />
        <Route path="/profile" element={<ProtectedRoute roles={["member", "pengurus", "admin"]}><ProfilePage /></ProtectedRoute>}/>
        <Route path="/upload" element={<ProtectedRoute roles={["pengurus", "admin"]}><UploadPage /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute roles={["pengurus", "admin"]}><AdminPage /></ProtectedRoute>} />
        <Route path="/admin/users" element={<ProtectedRoute roles={["admin"]}><UsersPage /></ProtectedRoute>} />
      </Routes>
    </BrowserRouter>
  );
}
