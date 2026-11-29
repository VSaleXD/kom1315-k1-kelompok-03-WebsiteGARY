import { useEffect, useState } from "react";
import { supabase } from "./supabase";

export type Role = "member" | "pengurus" | "admin";

type RoleState = {
  loading: boolean;
  userId: string | null;
  role: Role | null;
};

/**
 * Membaca sesi Supabase + role user dari tabel public.profiles.
 *
 * PENTING: ini hanya untuk UX (menyembunyikan/menampilkan halaman).
 * Penegakan hak akses yang sebenarnya ada di database lewat RLS (db/security.sql),
 * jadi walaupun orang mengakali kode frontend, query tetap ditolak server.
 *
 * Catatan integrasi: kalau AuthContext (Ale) sudah di-merge, hook ini bisa
 * diganti dengan useAuth() — cukup ubah import di ProtectedRoute.tsx dan UsersPage.tsx.
 */
export function useCurrentRole(): RoleState {
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [roleLoading, setRoleLoading] = useState(false);

  // 1) Ikuti sesi login
  useEffect(() => {
    if (!supabase) {
      setSessionChecked(true);
      return;
    }
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUserId(data.session?.user.id ?? null);
      setSessionChecked(true);
    });

    // Callback dibuat sinkron (tanpa await supabase di dalamnya) agar tidak deadlock.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // 2) Ambil role setiap user berubah. RLS: user hanya bisa membaca profile miliknya.
  useEffect(() => {
    if (!supabase || !userId) {
      setRole(null);
      setRoleLoading(false);
      return;
    }
    let active = true;
    setRoleLoading(true);

    supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        setRole(error || !data ? null : (data.role as Role));
        setRoleLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  return { loading: !sessionChecked || roleLoading, userId, role };
}
