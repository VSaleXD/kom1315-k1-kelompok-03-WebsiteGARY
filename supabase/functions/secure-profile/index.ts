
import { createClient } from "npm:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const encryptionKey = Deno.env.get("NIM_ENCRYPTION_KEY_V1")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function encodeBase64(value: Uint8Array): string {
  let binary = "";
  for (const byte of value) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

async function importEncryptionKey(): Promise<CryptoKey> {
  const rawKey = decodeBase64(encryptionKey);

  if (rawKey.length !== 32) {
    throw new Error("Encryption key must be 32 bytes");
  }

  return crypto.subtle.importKey(
    "raw",
    rawKey,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"],
  );
}

async function encryptData(value: string): Promise<string> {
  const key = await importEncryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(value);

  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintext,
  );

  return `v1.${encodeBase64(iv)}.${encodeBase64(new Uint8Array(encrypted))}`;
}

async function decryptData(value: string): Promise<string> {
  const parts = value.split(".");

  if (parts.length !== 3 || parts[0] !== "v1") {
    throw new Error("Invalid encrypted data format");
  }

  const iv = decodeBase64(parts[1]);
  const ciphertext = decodeBase64(parts[2]);

  if (iv.length !== 12) {
    throw new Error("Invalid IV");
  }

  const key = await importEncryptionKey();

  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext,
  );

  return new TextDecoder().decode(decrypted);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return response({ error: "Method not allowed" }, 405);
  }

  try {
    if (!encryptionKey || !supabaseUrl || !anonKey) {
      return response({ error: "Server configuration error" }, 500);
    }

    const authorization = req.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return response({ error: "Unauthorized" }, 401);
    }

    const token = authorization.slice("Bearer ".length);

    const authClient = createClient(supabaseUrl, anonKey, {
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser(token);

    if (authError || !user) {
      return response({ error: "Invalid session" }, 401);
    }

    const body = await req.json();

    if (body.action === "get") {
      const { data, error } = await authClient
        .from("profiles")
        .select("nim_enc, phone_enc")
        .eq("id", user.id)
        .maybeSingle();

      if (error) {
        return response({ error: "Failed to retrieve profile" }, 400);
      }

      const nim = data?.nim_enc
        ? await decryptData(data.nim_enc)
        : "";

      const phone = data?.phone_enc
        ? await decryptData(data.phone_enc)
        : "";

      return response({ nim, phone });
    }

    if (body.action === "save") {
      const nim = typeof body.nim === "string" ? body.nim.trim() : "";
      const phone = typeof body.phone === "string" ? body.phone.trim() : "";

      if (!/^[A-Za-z0-9]{8,15}$/.test(nim)) {
        return response(
          { error: "NIM harus berupa 11 karakter huruf dan angka" },
          400,
        );
      }

      if (
        phone &&
        !/^\+?[\d\s()-]{8,20}$/.test(phone)
      ) {
        return response(
          { error: "Format nomor HP tidak valid" },
          400,
        );
      }

      const encryptedNim = await encryptData(nim);
      const encryptedPhone = phone
        ? await encryptData(phone)
        : null;

      const { error } = await authClient
        .from("profiles")
        .update({
          nim_enc: encryptedNim,
          phone_enc: encryptedPhone,
        })
        .eq("id", user.id);

      if (error) {
        return response({ error: "Failed to save encrypted profile data" }, 400);
      }

      return response({ message: "Data profil berhasil disimpan" });
    }

    return response({ error: "Invalid action" }, 400);
  } catch {
    return response({ error: "Internal server error" }, 500);
  }
});
