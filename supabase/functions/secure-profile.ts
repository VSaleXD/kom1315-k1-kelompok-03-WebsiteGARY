import { createClient } from "@supabase/supabase-js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getKey(): Promise<CryptoKey> {
  const encoded = Deno.env.get("NIM_ENCRYPTION_KEY");
  if (!encoded) throw new Error("Encryption key is not configured");
  const raw = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  if (raw.length !== 32) throw new Error("Encryption key must be 32 bytes");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

const toBase64 = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes));

const fromBase64 = (value: string) =>
  Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return response({ error: "Unauthorized" }, 401);

    const token = authHeader.slice(7);
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    if (!url || !anon) return response({ error: "Server configuration error" }, 500);

    const client = createClient(url, anon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: authError } = await client.auth.getUser(token);
    if (authError || !userData.user) return response({ error: "Unauthorized" }, 401);
    const userId = userData.user.id;

    const body = await req.json();
    const action = body?.action;
    const key = await getKey();
    const keyVersion = Deno.env.get("NIM_ENCRYPTION_KEY_VERSION") ?? "v1";

    if (action === "save") {
      const nim = String(body?.nim ?? "").trim();
      if (!/^\d{8,15}$/.test(nim)) return response({ error: "NIM format invalid" }, 400);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encrypted = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        new TextEncoder().encode(nim),
      );
      const payload = {
        user_id: userId,
        nim_enc: toBase64(new Uint8Array(encrypted)),
        nim_iv: toBase64(iv),
        key_version: keyVersion,
        updated_at: new Date().toISOString(),
      };
      const { error } = await client.from("secure_profiles").upsert(payload, { onConflict: "user_id" });
      if (error) return response({ error: "Unable to save profile" }, 500);
      return response({ saved: true });
    }

    if (action === "get") {
      const { data, error } = await client
        .from("secure_profiles")
        .select("nim_enc,nim_iv,key_version")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) return response({ error: "Unable to retrieve profile" }, 500);
      if (!data) return response({ nim: null });
      if (data.key_version !== keyVersion) return response({ error: "Key version mismatch" }, 409);
      const decrypted = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: fromBase64(data.nim_iv) },
        key,
        fromBase64(data.nim_enc),
      );
      return response({ nim: new TextDecoder().decode(decrypted) });
    }

    return response({ error: "Unknown action" }, 400);
  } catch (_err) {
    return response({ error: "Request failed" }, 500);
  }
});
