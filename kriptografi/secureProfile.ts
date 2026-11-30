// Edge Function: secure-profile

import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const encoder = new TextEncoder();
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function getKey(): Promise<CryptoKey> {
  const raw = Deno.env.get("DATA_ENC_KEY");
  if (!raw) throw new Error("DATA_ENC_KEY belum diatur");
  const bytes = unb64(raw);
  if (bytes.length !== 32) throw new Error("DATA_ENC_KEY harus 32 byte (base64)");
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function encrypt(plain: string, userId: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: encoder.encode(userId) },
      await getKey(),
      encoder.encode(plain),
    ),
  );
  return `v1.${b64(iv)}.${b64(cipher)}`;
}

async function decrypt(token: string, userId: string): Promise<string> {
  const [version, iv, cipher] = token.split(".");
  if (version !== "v1" || !iv || !cipher) throw new Error("Format ciphertext tidak dikenal");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: unb64(iv), additionalData: encoder.encode(userId) },
    await getKey(),
    unb64(cipher),
  );
  return new TextDecoder().decode(plain);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method tidak diizinkan" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Belum login" }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    // Klien atas nama user: RLS tetap berlaku untuk semua query di bawah
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ error: "Sesi tidak valid" }, 401);
    const user = userData.user;

    const body = await req.json().catch(() => ({}));

    if (body.action === "save") {
      const nim = String(body.nim ?? "").trim();
      const phone = String(body.phone ?? "").trim();
      if (nim && !/^[A-Za-z0-9]{6,20}$/.test(nim)) return json({ error: "Format NIM tidak valid" }, 400);
      if (phone && !/^\+?[0-9]{8,15}$/.test(phone)) return json({ error: "Format nomor HP tidak valid" }, 400);

      const { error } = await userClient
        .from("profiles")
        .update({
          nim_enc: nim ? await encrypt(nim, user.id) : null,
          phone_enc: phone ? await encrypt(phone, user.id) : null,
        })
        .eq("id", user.id);
      if (error) return json({ error: "Gagal menyimpan data" }, 400);
      // Pencatatan 'update_pii' dilakukan oleh trigger database
      return json({ ok: true });
    }

    if (body.action === "get") {
      const targetId = typeof body.userId === "string" ? body.userId : user.id;
      // RLS: member hanya bisa membaca barisnya sendiri; admin bisa semua
      const { data: row, error } = await userClient
        .from("profiles")
        .select("id, nim_enc, phone_enc")
        .eq("id", targetId)
        .maybeSingle();
      if (error || !row) return json({ error: "Tidak diizinkan atau data tidak ditemukan" }, 403);

      const result = {
        nim: row.nim_enc ? await decrypt(row.nim_enc, targetId) : "",
        phone: row.phone_enc ? await decrypt(row.phone_enc, targetId) : "",
      };

      const adminClient = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      await adminClient.from("audit_logs").insert({
        actor_id: user.id,
        actor_email: user.email,
        action: "decrypt_pii",
        target_table: "profiles",
        target_id: targetId,
        detail: { self: targetId === user.id },
      });
      return json(result);
    }

    return json({ error: "Aksi tidak dikenal" }, 400);
  } catch (err) {
    console.error("secure-profile error:", err);
    return json({ error: "Terjadi kesalahan di server" }, 500);
  }
});
