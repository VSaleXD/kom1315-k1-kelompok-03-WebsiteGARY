import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";

const KEY_LENGTH = 32;
const IV_LENGTH = 12;

export function generateKey() {
  return randomBytes(KEY_LENGTH);
}

export function encryptNim(nim, key) {
  if (key.length !== KEY_LENGTH) {
    throw new Error("Key must be 32 bytes");
  }

  const iv = randomBytes(IV_LENGTH);

  const cipher = createCipheriv(
    "aes-256-gcm",
    key,
    iv,
  );

  const ciphertext = Buffer.concat([
    cipher.update(nim, "utf8"),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  const combined = Buffer.concat([
    ciphertext,
    tag,
  ]);

  return `v1.${iv.toString("base64")}.${combined.toString("base64")}`;
}

export function decryptNim(encrypted, key) {
  if (key.length !== KEY_LENGTH) {
    throw new Error("Key must be 32 bytes");
  }

  const parts = encrypted.split(".");

  if (parts.length !== 3 || parts[0] !== "v1") {
    throw new Error("Invalid format");
  }

  const iv = Buffer.from(parts[1], "base64");
  const combined = Buffer.from(parts[2], "base64");

  if (iv.length !== IV_LENGTH || combined.length < 16) {
    throw new Error("Invalid encrypted data");
  }

  const ciphertext = combined.subarray(0, -16);
  const tag = combined.subarray(-16);

  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    iv,
  );

  decipher.setAuthTag(tag);

  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
}