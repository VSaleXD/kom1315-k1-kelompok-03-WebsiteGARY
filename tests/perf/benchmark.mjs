import { createClient } from '@supabase/supabase-js';
import { webcrypto, randomBytes, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const pick = (...keys) => keys.map((k) => process.env[k]).find(Boolean);
const URL_ = pick('SUPABASE_URL', 'VITE_SUPABASE_URL');
const KEY = pick('SUPABASE_ANON_KEY', 'VITE_SUPABASE_ANON_KEY');
const N = Number(process.env.BENCH_N ?? 30);
const LOGIN_N = Number(process.env.BENCH_LOGIN_N ?? 8);
const WRITE_N = Number(process.env.BENCH_WRITE_N ?? 10);
const CONC = Number(process.env.BENCH_CONC ?? 20);
const ROLES = ['member', 'pengurus', 'admin'];
const ACC = Object.fromEntries(
  ROLES.map((r) => [r, {
    email: process.env[`TEST_${r.toUpperCase()}_EMAIL`],
    password: process.env[`TEST_${r.toUpperCase()}_PASSWORD`],
  }]),
);

const missing = [];
if (!URL_) missing.push('SUPABASE_URL (atau VITE_SUPABASE_URL)');
if (!KEY) missing.push('SUPABASE_ANON_KEY (atau VITE_SUPABASE_ANON_KEY)');
for (const r of ROLES) {
  if (!ACC[r].email) missing.push(`TEST_${r.toUpperCase()}_EMAIL`);
  if (!ACC[r].password) missing.push(`TEST_${r.toUpperCase()}_PASSWORD`);
}
if (missing.length) {
  console.error('Variabel lingkungan belum diisi:\n  ' + missing.join('\n  '));
  process.exit(2);
}

const stamp = Date.now();
const P = '[TEST] ';
const rows = [];
const pct = (a, p) => a[Math.min(a.length - 1, Math.max(0, Math.ceil((p / 100) * a.length) - 1))];
const fmt = (x) => (x < 1 ? x.toFixed(3) : x.toFixed(1));
function stats(ms) {
  const s = [...ms].sort((x, y) => x - y);
  const avg = s.reduce((a, b) => a + b, 0) / s.length;
  return { n: s.length, avg, p50: pct(s, 50), p95: pct(s, 95), min: s[0], max: s[s.length - 1] };
}
const must = (res) => {
  if (res.error) throw new Error(res.error.message);
  return res;
};
async function bench(name, n, fn, warmup = 2) {
  try {
    for (let i = 0; i < warmup; i++) await fn(-1 - i);
    const ms = [];
    for (let i = 0; i < n; i++) {
      const t0 = performance.now();
      await fn(i);
      ms.push(performance.now() - t0);
    }
    const s = { name, ...stats(ms) };
    rows.push(s);
    console.log(`${name.padEnd(62)} n=${s.n}  rata-rata ${fmt(s.avg)} ms  p95 ${fmt(s.p95)} ms`);
  } catch (e) {
    rows.push({ name, error: String(e?.message ?? e) });
    console.log(`${name.padEnd(62)} GAGAL: ${e?.message ?? e}`);
  }
}

// ---------- A. kriptografi lokal ----------
console.log('\n== A. AES-256-GCM lokal (Node WebCrypto, tanpa jaringan) ==');
{
  const { subtle } = webcrypto;
  const key = await subtle.importKey('raw', randomBytes(32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const aad = new TextEncoder().encode(randomUUID());
  const plain = new TextEncoder().encode('M0400000000'); // NIM dummy
  const encrypt = async () => {
    const iv = randomBytes(12);
    const ct = Buffer.from(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, plain));
    return `v1.${iv.toString('base64')}.${ct.toString('base64')}`;
  };
  const decrypt = async (token) => {
    const [, ivB64, ctB64] = token.split('.');
    return subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(ivB64, 'base64'), additionalData: aad }, key, Buffer.from(ctB64, 'base64'));
  };
  const sample = await encrypt();
  await bench('AES-256-GCM enkripsi 1 nilai (lokal)', 1000, encrypt, 50);
  await bench('AES-256-GCM dekripsi 1 nilai (lokal)', 1000, () => decrypt(sample), 50);
}

// ---------- B. jaringan ----------
console.log('\n== B. Operasi ke Supabase (end-to-end) ==');
const mk = () => createClient(URL_, KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
async function login(role) {
  const client = mk();
  const { data, error } = await client.auth.signInWithPassword(ACC[role]);
  if (error) throw new Error(`Login ${role} gagal: ${error.message}`);
  return { client, id: data.user.id };
}

await bench('Login (signInWithPassword)', LOGIN_N, async () => must(await mk().auth.signInWithPassword(ACC.member)), 1);

const U = {};
for (const r of ROLES) U[r] = await login(r);
const anon = mk();

await bench('Baca games - anon (baseline, tanpa JWT)', N, async () => must(await anon.from('games').select('id,title').limit(50)));
await bench('Baca games - member (JWT + RLS)', N, async () => must(await U.member.client.from('games').select('id,title').limit(50)));
await bench('Baca profil sendiri - member (RLS profiles)', N, async () => must(await U.member.client.from('profiles').select('id,role,full_name').eq('id', U.member.id)));
await bench('Baca audit_logs 50 baris - admin (RLS + app_role())', N, async () => must(await U.admin.client.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(50)));

const titles = [];
await bench(`Tambah game - pengurus (RLS insert + trigger audit)`, WRITE_N, async (i) => {
  const t = `${P}bench ${stamp}-${i}`;
  must(await U.pengurus.client.from('games').insert({
    title: t, genre: 'Test', description: `${P}benchmark`,
    image_url: 'https://example.com/bench.png', game_url: 'https://example.com/bench',
  }));
  titles.push(t);
}, 0);
if (titles.length) {
  await bench('Hapus game - admin (RLS delete + trigger audit)', titles.length, async (i) => must(await U.admin.client.from('games').delete().eq('title', titles[i])), 0);
}
await U.admin.client.from('games').delete().like('title', `${P}bench ${stamp}%`);

try {
  const per = [];
  const walls = [];
  for (let round = 0; round < 3; round++) {
    const t0 = performance.now();
    await Promise.all(Array.from({ length: CONC }, async () => {
      const s = performance.now();
      must(await U.member.client.from('games').select('id,title').limit(50));
      per.push(performance.now() - s);
    }));
    walls.push(performance.now() - t0);
  }
  rows.push({ name: `${CONC} request paralel baca games - member (per request)`, ...stats(per) });
  rows.push({ name: `${CONC} request paralel baca games - member (waktu total, 3 ronde)`, ...stats(walls) });
  console.log(`${CONC} request paralel: p95 per request ${fmt(stats(per).p95)} ms, total rata-rata ${fmt(stats(walls).avg)} ms`);
} catch (e) {
  rows.push({ name: `${CONC} request paralel baca games - member`, error: String(e?.message ?? e) });
  console.log(`Beban paralel GAGAL: ${e?.message ?? e}`);
}

for (const [label, envName] of [['GET', 'SECURE_PROFILE_BODY_GET'], ['SAVE', 'SECURE_PROFILE_BODY_SAVE']]) {
  if (!process.env[envName]) {
    console.log(`Edge Function secure-profile (${label}) dilewati: ${envName} belum diisi`);
    continue;
  }
  const body = JSON.parse(process.env[envName]);
  await bench(`Edge Function secure-profile ${label} - member (JWT + AES-GCM + DB)`, Math.min(N, 15), async () => {
    const { error } = await U.member.client.functions.invoke('secure-profile', { body });
    if (error) throw new Error(error.message);
  });
}

// ---------- ringkasan ----------
const byName = (prefix) => rows.find((r) => r.name?.startsWith(prefix) && !r.error);
const anonRow = byName('Baca games - anon');
const memRow = byName('Baca games - member');
const notes = [];
if (anonRow && memRow) {
  notes.push(`- Selisih rata-rata baca games member vs anon: ${fmt(memRow.avg - anonRow.avg)} ms (JWT + RLS; noise jaringan ikut berpengaruh).`);
}
const enc = byName('AES-256-GCM enkripsi');
const dec = byName('AES-256-GCM dekripsi');
if (enc && dec) {
  notes.push(`- Enkripsi 1 nilai: ${fmt(enc.avg)} ms, dekripsi: ${fmt(dec.avg)} ms rata-rata (lokal). Dibanding latensi jaringan, biaya kripto tidak signifikan.`);
}

const md = [
  '# Hasil Benchmark Kinerja Modul Keamanan', '',
  `- Waktu: ${new Date().toISOString()}`,
  `- Node: ${process.version} | ${os.platform()} ${os.release()} | CPU: ${os.cpus()[0]?.model ?? '-'}`,
  `- Iterasi: baca N=${N}, login N=${LOGIN_N}, tulis N=${WRITE_N}, paralel=${CONC}`,
  '- Satuan: milidetik (ms). Waktu jaringan ke Supabase ikut terukur.', '',
  '| Skenario | n | rata-rata | p50 | p95 | min | maks |',
  '|---|---|---|---|---|---|---|',
  ...rows.map((r) => (r.error
    ? `| ${r.name} | - | gagal: ${String(r.error).replace(/\|/g, '/')} | | | | |`
    : `| ${r.name} | ${r.n} | ${fmt(r.avg)} | ${fmt(r.p50)} | ${fmt(r.p95)} | ${fmt(r.min)} | ${fmt(r.max)} |`)),
  '', ...notes, '',
].join('\n');
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'last-run.md'), md);
console.log('\nTersimpan: tests/perf/last-run.md');
