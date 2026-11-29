import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { encryptNim, decryptNim } from "./crypto.mjs";

test("round trip: decrypt returns original NIM", async () => {
  const key = webcrypto.getRandomValues(new Uint8Array(32));
  const original = "1234567890";
  const { iv, cipher } = await encryptNim(original, key);
  assert.notEqual(new TextDecoder().decode(cipher), original);
  assert.equal(await decryptNim(iv, cipher, key), original);
});

test("different random IVs produce distinct ciphertexts", async () => {
  const key = webcrypto.getRandomValues(new Uint8Array(32));
  const a = await encryptNim("1234567890", key);
  const b = await encryptNim("1234567890", key);
  assert.notDeepEqual(a.iv, b.iv);
  assert.notDeepEqual(new Uint8Array(a.cipher), new Uint8Array(b.cipher));
});

test("modified ciphertext fails authentication", async () => {
  const key = webcrypto.getRandomValues(new Uint8Array(32));
  const { iv, cipher } = await encryptNim("1234567890", key);
  const changed = new Uint8Array(cipher);
  changed[0] ^= 1;
  await assert.rejects(() => decryptNim(iv, changed, key));
});

test("wrong key fails decryption", async () => {
  const key = webcrypto.getRandomValues(new Uint8Array(32));
  const wrong = webcrypto.getRandomValues(new Uint8Array(32));
  const { iv, cipher } = await encryptNim("1234567890", key);
  await assert.rejects(() => decryptNim(iv, cipher, wrong));
});
