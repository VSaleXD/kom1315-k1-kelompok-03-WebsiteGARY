import test from "node:test";
import assert from "node:assert/strict";

import {
  generateKey,
  encryptNim,
  decryptNim,
} from "./crypto.mjs";

test("NIM dapat dienkripsi dan didekripsi kembali", () => {
  const key = generateKey();
  const nim = "G12345678";

  const encrypted = encryptNim(nim, key);
  const decrypted = decryptNim(encrypted, key);

  assert.equal(decrypted, nim);
});

test("Ciphertext tidak sama dengan plaintext", () => {
  const key = generateKey();
  const nim = "G12345678";

  const encrypted = encryptNim(nim, key);

  assert.notEqual(encrypted, nim);
  assert.ok(encrypted.startsWith("v1."));
});

test("Enkripsi menghasilkan ciphertext berbeda setiap kali", () => {
  const key = generateKey();
  const nim = "G12345678";

  const encrypted1 = encryptNim(nim, key);
  const encrypted2 = encryptNim(nim, key);

  assert.notEqual(encrypted1, encrypted2);
});

test("Dekripsi gagal dengan key yang berbeda", () => {
  const key1 = generateKey();
  const key2 = generateKey();

  const encrypted = encryptNim("G12345678", key1);

  assert.throws(() => {
    decryptNim(encrypted, key2);
  });
});

test("Dekripsi gagal jika ciphertext diubah", () => {
  const key = generateKey();

  const encrypted = encryptNim("G12345678", key);
  const parts = encrypted.split(".");

  const data = Buffer.from(parts[2], "base64");
  data[0] ^= 1;

  parts[2] = data.toString("base64");

  assert.throws(() => {
    decryptNim(parts.join("."), key);
  });
});

test("Format ciphertext menggunakan versi v1", () => {
  const key = generateKey();

  const encrypted = encryptNim("G12345678", key);
  const parts = encrypted.split(".");

  assert.equal(parts.length, 3);
  assert.equal(parts[0], "v1");
});