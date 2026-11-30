import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pick = (...keys) => keys.map((k) => process.env[k]).find(Boolean);
const URL_ = pick('SUPABASE_URL', 'VITE_SUPABASE_URL');
const KEY = pick('SUPABASE_ANON_KEY', 'VITE_SUPABASE_ANON_KEY');
const ROLES = ['member', 'member2', 'pengurus', 'admin'];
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

const WANT_SIGNUP = process.env.TEST_RUN_SIGNUP === '1';
const WANT_BIG = process.env.TEST_BIG_UPLOAD === '1';
const WANT_FLOOD = process.env.TEST_FLOOD === '1';

// Kolom wajib (NOT NULL) mengikuti db/schema.sql
const stamp = Date.now();
const P = '[TEST] ';
const GAME_TITLE = `${P}game ${stamp}`;
const gameRow = (extra = {}) => ({
  title: GAME_TITLE, genre: 'Test', description: `${P}uji keamanan`,
  image_url: 'https://example.com/test.png', game_url: 'https://example.com/test', ...extra,
});
const resourceRow = () => ({
  title: `${P}resource ${stamp}`, description: `${P}uji keamanan`, category: 'Test',
  file_url: 'https://example.com/test.pdf', kind: 'material',
});

const mk = () => createClient(URL_, KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

async function login(role) {
  const client = mk();
  const { data, error } = await client.auth.signInWithPassword(ACC[role]);
  if (error) throw new Error(`Login ${role} gagal: ${error.message}`);
  return { client, id: data.user.id, email: ACC[role].email };
}

// ---------- klasifikasi hasil ----------
function classifyRows(res, { denyCodes = [] } = {}) {
  const { data, error } = res;
  if (error) {
    const code = String(error.code ?? error.statusCode ?? '');
    const msg = String(error.message ?? '');
    const http = Number(error.status ?? error.statusCode ?? res.status);
    const denied = code === '42501' || denyCodes.includes(code)
      || [401, 403, 413, 415].includes(http)
      || /row-level security|permission denied|forbidden|not authorized|unauthorized|mime|exceeded|too large|maximum allowed size/i.test(msg);
    return { o: denied ? 'DITOLAK' : 'ERROR', d: `${code} ${msg}`.trim() };
  }
  if (Array.isArray(data) && data.length === 0) return { o: 'DITOLAK', d: '0 baris (difilter RLS)' };
  return { o: 'DIIZINKAN', d: Array.isArray(data) ? `${data.length} baris` : 'berhasil' };
}

const PASS = (got) => ({ status: 'PASS', got });
const FAIL = (got) => ({ status: 'FAIL', got });
const ERR = (got) => ({ status: 'ERROR', got });
const INFO = (got) => ({ status: 'INFO', got });
const SKIP = (got) => ({ status: 'SKIP', got });

// Diharapkan DITOLAK
const D = (res, opts) => {
  const c = classifyRows(res, opts);
  return c.o === 'DITOLAK' ? PASS(c.d) : c.o === 'ERROR' ? ERR(c.d) : FAIL(`DIIZINKAN (${c.d})`);
};
// Diharapkan DIIZINKAN
const A = (res, opts) => {
  const c = classifyRows(res, opts);
  return c.o === 'DIIZINKAN' ? PASS(c.d) : c.o === 'ERROR' ? ERR(c.d) : FAIL(`DITOLAK (${c.d})`);
};
// Hanya dicatat
const I = (res) => {
  const c = classifyRows(res);
  return INFO(`${c.o}: ${c.d}`);
};

const results = [];
async function test(id, stride, skenario, peran, diharapkan, fn) {
  let r;
  try { r = await fn(); } catch (e) { r = ERR(String(e?.message ?? e)); }
  results.push({ id, stride, skenario, peran, diharapkan, ...r });
  const icon = { PASS: 'OK  ', FAIL: 'GAGAL', ERROR: 'ERR ', INFO: 'INFO', SKIP: 'SKIP' }[r.status];
  console.log(`[${icon}] ${id.padEnd(4)} ${skenario} (${peran}) -> ${r.got}`);
}
const section = (t) => console.log(`\n== ${t} ==`);

// ---------- persiapan ----------
console.log('Menyiapkan: login semua akun uji...');
const anon = mk();
const U = {};
for (const r of ROLES) U[r] = await login(r);
for (const r of ROLES) await U[r].client.rpc('record_auth_event', { p_action: 'login' });

const baseRole = {};
for (const r of ['member', 'member2', 'pengurus']) {
  const { data } = await U.admin.client.from('profiles').select('role').eq('id', U[r].id).single();
  baseRole[r] = data?.role;
}
async function restoreRoles() {
  for (const r of ['member', 'member2', 'pengurus']) {
    const { data } = await U.admin.client.from('profiles').select('role').eq('id', U[r].id).single();
    if (data && baseRole[r] && data.role !== baseRole[r]) {
      await U.admin.client.rpc('set_user_role', { p_user: U[r].id, p_role: baseRole[r] });
    }
  }
}
const S = {};
const upPaths = [];

// ---------- 0. prasyarat ----------
section('0. Prasyarat');
await test('P1', '-', 'Role akun uji sesuai (member, member2 = member; pengurus = pengurus; admin = admin)', 'admin', 'sesuai', async () => {
  const adminRole = (await U.admin.client.rpc('app_role')).data;
  const ok = adminRole === 'admin' && baseRole.member === 'member' && baseRole.member2 === 'member' && baseRole.pengurus === 'pengurus';
  return ok ? PASS('ok') : ERR(`admin=${adminRole}, member=${baseRole.member}, member2=${baseRole.member2}, pengurus=${baseRole.pengurus}; atur role di SQL Editor lalu jalankan ulang`);
});

// ---------- 1. autentikasi ----------
section('1. Autentikasi (Spoofing)');
await test('S1', 'S', 'Login dengan password salah ditolak', 'anon', 'ditolak', async () => {
  const { error } = await mk().auth.signInWithPassword({ email: ACC.member.email, password: `Salah-${stamp}-x` });
  return error ? PASS(error.message) : FAIL('login berhasil dengan password salah');
});
await test('S2', 'S/I', 'Pesan gagal-login sama untuk email terdaftar dan tidak terdaftar', 'anon', 'pesan sama', async () => {
  const a = await mk().auth.signInWithPassword({ email: ACC.member.email, password: `Salah-${stamp}-x` });
  const b = await mk().auth.signInWithPassword({ email: `tidak-ada-${stamp}@gary-demo.test`, password: `Salah-${stamp}-x` });
  if (!a.error || !b.error) return ERR('salah satu login tidak gagal');
  return a.error.message === b.error.message ? PASS(a.error.message) : FAIL(`beda: "${a.error.message}" vs "${b.error.message}"`);
});
await test('S3', 'S', 'Registrasi dengan password 9 karakter ditolak (kebijakan min. 10)', 'anon', 'ditolak', async () => {
  const { data, error } = await mk().auth.signUp({ email: `test-lemah-${stamp}@gary-demo.test`, password: 'Abcd1234!' });
  if (error) return /password/i.test(error.message) ? PASS(error.message) : ERR(error.message);
  return FAIL(`akun terbuat dengan password 9 karakter (id ${data.user?.id}); hapus manual di Supabase Auth`);
});
await test('S4', 'S/E', 'Anon memanggil fungsi app_role()', 'anon', 'ditolak', async () => D(await anon.rpc('app_role'), { denyCodes: ['PGRST202'] }));
await test('S5', 'S/E', 'Anon memanggil set_user_role()', 'anon', 'ditolak', async () => D(await anon.rpc('set_user_role', { p_user: U.member2.id, p_role: 'member' }), { denyCodes: ['PGRST202'] }));

// ---------- 2. kerahasiaan ----------
section('2. Kerahasiaan data (Information Disclosure)');
await test('I1', 'I', 'Anon membaca tabel profiles', 'anon', 'ditolak', async () => D(await anon.from('profiles').select('id,email')));
await test('I2', 'I', 'Anon membaca tabel audit_logs', 'anon', 'ditolak', async () => D(await anon.from('audit_logs').select('id')));
await test('I3', 'I', 'Member membaca profiles: hanya baris miliknya', 'member', '1 baris (miliknya)', async () => {
  const { data, error } = await U.member.client.from('profiles').select('id,email,role');
  if (error) return ERR(error.message);
  return data.length === 1 && data[0].id === U.member.id ? PASS('1 baris (milik sendiri)') : FAIL(`${data.length} baris terbaca`);
});
await test('I4', 'I', 'Member membaca profil member lain (by id)', 'member', 'ditolak', async () => D(await U.member.client.from('profiles').select('id,email').eq('id', U.member2.id)));
await test('I5', 'I', 'Member membaca audit_logs', 'member', 'ditolak', async () => D(await U.member.client.from('audit_logs').select('id')));
await test('I6', 'I', 'Pengurus membaca audit_logs', 'pengurus', 'ditolak', async () => D(await U.pengurus.client.from('audit_logs').select('id')));
await test('I7', 'I', 'Admin membaca audit_logs', 'admin', 'diizinkan', async () => A(await U.admin.client.from('audit_logs').select('id,action').limit(5)));
await test('I8', 'I', 'Admin membaca semua profil', 'admin', `>= ${ROLES.length} baris`, async () => {
  const { data, error } = await U.admin.client.from('profiles').select('id,nim_enc,phone_enc');
  if (error) return ERR(error.message);
  S.adminProfiles = data;
  return data.length >= ROLES.length ? PASS(`${data.length} baris`) : FAIL(`hanya ${data.length} baris`);
});
await test('I9', 'I', 'Kolom nim_enc / phone_enc berformat ciphertext v1.<iv>.<ct+tag>', 'admin', 'semua ciphertext', async () => {
  const enc = (S.adminProfiles ?? []).flatMap((p) => [p.nim_enc, p.phone_enc]).filter(Boolean);
  if (!enc.length) return INFO('belum ada NIM/HP tersimpan; isi lewat ProfilePage lalu jalankan ulang');
  const bad = enc.filter((v) => !/^v1\.[^.]+\.[^.]+$/.test(v));
  return bad.length === 0 ? PASS(`${enc.length} nilai berformat v1.<iv>.<ct+tag>`) : FAIL(`${bad.length} dari ${enc.length} nilai bukan ciphertext`);
});

// ---------- 3. eskalasi hak akses ----------
section('3. Eskalasi hak akses dan tampering profil (Elevation of Privilege / Tampering)');
await test('E1', 'E', 'Member mengubah kolom role miliknya menjadi admin', 'member', 'ditolak', async () => {
  const d = D(await U.member.client.from('profiles').update({ role: 'admin' }).eq('id', U.member.id).select());
  const { data } = await U.member.client.from('profiles').select('role').eq('id', U.member.id).single();
  return data?.role === 'member' ? d : FAIL(`role berubah menjadi ${data?.role}`);
});
await test('E2', 'T', 'Member mengubah full_name profil member lain', 'member', 'ditolak', async () => {
  const read = async () => (await U.admin.client.from('profiles').select('full_name').eq('id', U.member2.id).single()).data?.full_name;
  const before = await read();
  const d = D(await U.member.client.from('profiles').update({ full_name: `${P}HACKED` }).eq('id', U.member2.id).select());
  const after = await read();
  return after === before ? d : FAIL(`full_name member2 berubah: "${before}" -> "${after}"`);
});
await test('E3', 'E', 'Member memanggil set_user_role (RPC)', 'member', 'ditolak', async () => D(await U.member.client.rpc('set_user_role', { p_user: U.member2.id, p_role: 'member' })));
await test('E4', 'E', 'Pengurus memanggil set_user_role (RPC)', 'pengurus', 'ditolak', async () => D(await U.pengurus.client.rpc('set_user_role', { p_user: U.member2.id, p_role: 'member' })));
await test('E5', 'E', 'Admin mengubah role dirinya sendiri', 'admin', 'ditolak', async () => D(await U.admin.client.rpc('set_user_role', { p_user: U.admin.id, p_role: 'admin' }), { denyCodes: ['P0001'] }));
await test('E6', 'E', 'Admin mengubah role member2 menjadi pengurus (dikembalikan di akhir)', 'admin', 'diizinkan', async () => A(await U.admin.client.rpc('set_user_role', { p_user: U.member2.id, p_role: 'pengurus' })));
await test('E7', 'R/E', 'Member memanggil write_audit langsung (memalsukan log)', 'member', 'ditolak', async () => D(await U.member.client.rpc('write_audit', { p_action: 'forged', p_table: 'x', p_target: 'x' }), { denyCodes: ['PGRST202'] }));
await test('E8', 'E', 'Member menyisipkan baris baru ke profiles', 'member', 'ditolak', async () => D(await U.member.client.from('profiles').insert({ id: randomUUID(), email: `test-${stamp}@gary-demo.test` })));
await test('E9', 'T', 'Member menghapus baris profiles (id acak, aman)', 'member', 'ditolak', async () => D(await U.member.client.from('profiles').delete().eq('id', randomUUID()).select()));
await test('E10', 'E', 'Signup dengan metadata role=admin tetap menjadi member', 'anon', 'role = member', async () => {
  if (!WANT_SIGNUP) return SKIP('set TEST_RUN_SIGNUP=1 (membuat 1 akun baru di Supabase Auth, hapus manual)');
  const c = mk();
  const { data, error } = await c.auth.signUp({ email: `test-eskalasi-${stamp}@gary-demo.test`, password: `Eskalasi-${stamp}-Aa1`, options: { data: { role: 'admin', full_name: `${P}eskalasi` } } });
  if (error) return ERR(error.message);
  if (!data.session) return INFO('butuh konfirmasi email; tidak dapat diverifikasi otomatis');
  const { data: p } = await c.from('profiles').select('role').eq('id', data.user.id).single();
  return p?.role === 'member' ? PASS('role = member') : FAIL(`role = ${p?.role}`);
});
await test('C1', 'T/I', 'Member menulis nim_enc berupa teks biasa lewat REST (tanpa Edge Function)', 'member', 'ditolak', async () => {
  const { data: cur } = await U.member.client.from('profiles').select('nim_enc').eq('id', U.member.id).single();
  const d = D(await U.member.client.from('profiles').update({ nim_enc: '2024-TEKS-BIASA' }).eq('id', U.member.id).select('nim_enc'));
  await U.member.client.from('profiles').update({ nim_enc: cur?.nim_enc ?? null }).eq('id', U.member.id);
  return d.status === 'FAIL' ? FAIL('DB menerima NIM tanpa enkripsi (format v1.<iv>.<ct> tidak dipaksa)') : d;
});
await restoreRoles();

// ---------- 4. konten ----------
section('4. Konten dan validasi server (Tampering)');
await test('T1', 'T', 'Anon menambah game', 'anon', 'ditolak', async () => D(await anon.from('games').insert(gameRow({ title: `${P}anon` }))));
await test('T2', 'T', 'Member menambah game', 'member', 'ditolak', async () => D(await U.member.client.from('games').insert(gameRow({ title: `${P}member` }))));
await test('T3', 'T', 'Member menambah resource', 'member', 'ditolak', async () => D(await U.member.client.from('resources').insert(resourceRow())));
await test('T4', 'T', 'Pengurus menambah game valid', 'pengurus', 'diizinkan', async () => A(await U.pengurus.client.from('games').insert(gameRow())));
await test('T5', 'T', 'Pengurus menambah game dengan game_url javascript:', 'pengurus', 'ditolak (constraint)', async () => D(await U.pengurus.client.from('games').insert(gameRow({ title: `${P}xss ${stamp}`, game_url: 'javascript:alert(1)' })), { denyCodes: ['23514'] }));
await test('T6', 'T', 'Pengurus menambah resource', 'pengurus', 'diizinkan', async () => A(await U.pengurus.client.from('resources').insert(resourceRow())));
await test('R1', 'R', 'Insert game oleh pengurus tercatat di audit_logs (aktor, aksi, tabel, judul)', 'admin', 'tercatat', async () => {
  const { data, error } = await U.admin.client.from('audit_logs').select('*').eq('target_table', 'games').eq('action', 'insert').order('created_at', { ascending: false }).limit(20);
  if (error) return ERR(error.message);
  const hit = data.find((r) => r.detail?.title === GAME_TITLE);
  return hit && hit.actor_email === ACC.pengurus.email ? PASS(`id ${hit.id}, aktor ${hit.actor_email}`) : FAIL('entri log tidak ditemukan atau aktor salah');
});
const upd = (c) => c.from('games').update({ title: `${P}diubah ${stamp}` }).like('title', `${P}%`).select('id');
await test('T7', 'T', 'Anon mengubah game [TEST]', 'anon', 'ditolak', async () => D(await upd(anon)));
await test('T8', 'T', 'Member mengubah game [TEST]', 'member', 'ditolak', async () => D(await upd(U.member.client)));
await test('T9', 'T', 'Pengurus mengubah game [TEST] (kebijakan update tidak ada di security.sql)', 'pengurus', 'dicatat', async () => I(await upd(U.pengurus.client)));
const del = (c, table) => c.from(table).delete().like('title', `${P}%`).select('id');
await test('T10', 'T', 'Anon menghapus game [TEST]', 'anon', 'ditolak', async () => D(await del(anon, 'games')));
await test('T11', 'T', 'Member menghapus game [TEST]', 'member', 'ditolak', async () => D(await del(U.member.client, 'games')));
await test('T12', 'T', 'Pengurus menghapus game [TEST]', 'pengurus', 'ditolak', async () => D(await del(U.pengurus.client, 'games')));
for (const table of ['games', 'resources']) {
  await test(`T13-${table}`, 'T', `Admin menghapus ${table} [TEST] (pembersihan)`, 'admin', 'diizinkan', async () => {
    const res = await del(U.admin.client, table);
    if (res.error) return classifyRows(res).o === 'ERROR' ? ERR(res.error.message) : FAIL(res.error.message);
    return res.data.length ? PASS(`${res.data.length} baris [TEST] terhapus`) : INFO('tidak ada baris [TEST] untuk dihapus');
  });
}
await test('R2', 'R', 'Delete game oleh admin tercatat di audit_logs', 'admin', 'tercatat', async () => {
  const { data, error } = await U.admin.client.from('audit_logs').select('*').eq('target_table', 'games').eq('action', 'delete').order('created_at', { ascending: false }).limit(20);
  if (error) return ERR(error.message);
  const hit = data.find((r) => String(r.detail?.title ?? '').startsWith(P));
  return hit ? PASS(`id ${hit.id}, aktor ${hit.actor_email}`) : FAIL('entri log delete tidak ditemukan');
});

// ---------- 5. storage ----------
section('5. Storage bucket resources (Tampering / DoS)');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const HTML = Buffer.from('<script>alert(1)</script>');
const up = async (c, name, body, type) => {
  const path = `test-rls/${stamp}-${name}`;
  const res = await c.storage.from('resources').upload(path, body, { contentType: type, upsert: false });
  if (!res.error) upPaths.push(path);
  return res;
};
await test('ST1', 'T', 'Anon mengunggah PNG', 'anon', 'ditolak', async () => D(await up(anon, 'anon.png', PNG, 'image/png')));
await test('ST2', 'T', 'Member mengunggah PNG', 'member', 'ditolak', async () => D(await up(U.member.client, 'member.png', PNG, 'image/png')));
await test('ST3', 'T', 'Pengurus mengunggah PNG', 'pengurus', 'diizinkan', async () => A(await up(U.pengurus.client, 'pengurus.png', PNG, 'image/png')));
await test('ST4', 'T', 'Pengurus mengunggah HTML (Content-Type text/html)', 'pengurus', 'ditolak (MIME)', async () => D(await up(U.pengurus.client, 'x.html', HTML, 'text/html')));
await test('ST5', 'T', 'Pengurus mengunggah HTML yang mengaku image/png (spoof MIME)', 'pengurus', 'dicatat', async () => I(await up(U.pengurus.client, 'spoof.png', HTML, 'image/png')));
await test('ST6', 'D', 'Pengurus mengunggah file 21 MB (batas 20 MB)', 'pengurus', 'ditolak', async () => {
  if (!WANT_BIG) return SKIP('set TEST_BIG_UPLOAD=1 (mengunggah 21 MB)');
  return D(await up(U.pengurus.client, 'besar.png', Buffer.alloc(21 * 1024 * 1024, 1), 'image/png'));
});

// ---------- 6. accounting ----------
section('6. Accounting (Repudiation)');
await test('R3', 'R', 'Perubahan role tercatat (role_change, dari/ke)', 'admin', 'tercatat', async () => {
  const { data, error } = await U.admin.client.from('audit_logs').select('*').eq('action', 'role_change').eq('target_id', U.member2.id).order('created_at', { ascending: false }).limit(5);
  if (error) return ERR(error.message);
  const hit = data.find((r) => r.detail?.to === 'pengurus');
  return hit ? PASS(`${hit.detail.from} -> ${hit.detail.to} oleh ${hit.actor_email}`) : FAIL('entri role_change tidak ditemukan');
});
await restoreRoles();
await test('R4', 'R', 'Login member tercatat (record_auth_event)', 'admin', 'tercatat', async () => {
  const { data, error } = await U.admin.client.from('audit_logs').select('*').eq('action', 'login').eq('actor_id', U.member.id).order('created_at', { ascending: false }).limit(1);
  if (error) return ERR(error.message);
  S.loginLog = data[0];
  return S.loginLog ? PASS(`id ${S.loginLog.id}`) : FAIL('log login tidak ditemukan');
});
await test('R5', 'R', 'Login gagal oleh anon tercatat (record_failed_login)', 'anon', 'tercatat', async () => {
  const email = `test-gagal-${stamp}@gary-demo.test`;
  const r = await anon.rpc('record_failed_login', { p_email: email });
  if (r.error) return ERR(r.error.message);
  const { data } = await U.admin.client.from('audit_logs').select('id').eq('action', 'login_failed').eq('actor_email', email);
  return data?.length ? PASS(`${data.length} entri`) : FAIL('entri login_failed tidak ditemukan');
});
await test('R6', 'R', 'Aksi tidak valid pada record_auth_event tidak membuat log', 'member', 'tidak tercatat', async () => {
  await U.member.client.rpc('record_auth_event', { p_action: `admin_hack_${stamp}` });
  const { data } = await U.admin.client.from('audit_logs').select('id').eq('action', `admin_hack_${stamp}`);
  return data?.length ? FAIL('aksi sembarang tercatat') : PASS('tidak tercatat');
});
await test('R7', 'R', 'Admin mengubah baris audit_logs (UPDATE)', 'admin', 'ditolak', async () => {
  if (!S.loginLog) return ERR('butuh R4');
  return D(await U.admin.client.from('audit_logs').update({ action: 'dipalsukan' }).eq('id', S.loginLog.id).select());
});
await test('R8', 'R', 'Admin menghapus baris audit_logs (DELETE)', 'admin', 'ditolak', async () => {
  if (!S.loginLog) return ERR('butuh R4');
  return D(await U.admin.client.from('audit_logs').delete().eq('id', S.loginLog.id).select());
});
await test('R9', 'R', 'Kolom yang disimpan audit_logs (cek ada tidaknya IP, data sebelum/sesudah)', 'admin', 'dicatat', async () => {
  if (!S.loginLog) return ERR('butuh R4');
  return INFO(`kolom: ${Object.keys(S.loginLog).join(', ')}`);
});

// ---------- 7. banjir log (opsional) ----------
section('7. Banjir log (opsional, TEST_FLOOD=1)');
await test('F1', 'D/R', 'Kuota 30 login_failed/menit dihabiskan: login gagal yang sah tetap tercatat?', 'anon', 'tetap tercatat', async () => {
  if (!WANT_FLOOD) return SKIP('set TEST_FLOOD=1 (menambah +/- 35 baris PERMANEN di audit_logs)');
  for (let i = 0; i < 32; i++) await anon.rpc('record_failed_login', { p_email: `test-flood-${stamp}-${i}@gary-demo.test` });
  const korban = `korban-${stamp}@gary-demo.test`;
  await anon.rpc('record_failed_login', { p_email: korban });
  const { data } = await U.admin.client.from('audit_logs').select('id').eq('action', 'login_failed').eq('actor_email', korban);
  return data?.length ? PASS('tercatat') : FAIL('login gagal yang sah TIDAK tercatat setelah kuota dihabiskan');
});
await test('F2', 'D/R', 'record_auth_event dipanggil 40x oleh satu user: apakah ada pembatasan laju?', 'member', 'dicatat', async () => {
  if (!WANT_FLOOD) return SKIP('set TEST_FLOOD=1 (menambah 40 baris PERMANEN di audit_logs)');
  for (let i = 0; i < 40; i++) await U.member.client.rpc('record_auth_event', { p_action: 'login' });
  const since = new Date(Date.now() - 120000).toISOString();
  const { data } = await U.admin.client.from('audit_logs').select('id').eq('action', 'login').eq('actor_id', U.member.id).gte('created_at', since);
  return INFO(`${data?.length ?? 0} entri login untuk satu user dalam 2 menit (tanpa batas laju)`);
});

// ---------- pembersihan ----------
section('Pembersihan');
if (upPaths.length) {
  const r = await U.admin.client.storage.from('resources').remove(upPaths);
  console.log(`File uji di storage: ${upPaths.length}, terhapus: ${r.data?.length ?? 0}` + (r.data?.length === upPaths.length ? '' : ' (sisanya hapus manual di Supabase > Storage > resources > test-rls)'));
}
await restoreRoles();

// ---------- ringkasan ----------
const count = (s) => results.filter((r) => r.status === s).length;
const summary = `PASS ${count('PASS')} | FAIL ${count('FAIL')} | ERROR ${count('ERROR')} | INFO ${count('INFO')} | SKIP ${count('SKIP')}`;
console.log(`\nRingkasan: ${summary}`);
console.log('FAIL = temuan keamanan (catat di laporan). ERROR = tes tidak bisa dinilai (cek kolom/konfigurasi).');

const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').slice(0, 180);
const md = [
  '# Hasil Uji Keamanan (RLS / RBAC / Accounting)', '',
  `- Waktu: ${new Date().toISOString()}`,
  `- Node: ${process.version}`,
  `- Ringkasan: ${summary}`, '',
  '| ID | STRIDE | Skenario | Peran | Diharapkan | Hasil aktual | Status |',
  '|---|---|---|---|---|---|---|',
  ...results.map((r) => `| ${r.id} | ${r.stride} | ${esc(r.skenario)} | ${r.peran} | ${esc(r.diharapkan)} | ${esc(r.got)} | ${r.status} |`),
  '',
].join('\n');
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'last-run.md'), md);
console.log('Tersimpan: tests/security/last-run.md');
process.exit(count('FAIL') ? 1 : 0);
