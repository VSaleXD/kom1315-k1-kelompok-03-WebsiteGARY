<section align="center">
  <img src="Assets/Images/gary_logo.png" alt="Logo Gary" width="280" style="margin-bottom: 1.5rem;"/>
  <div align="center">
    <h1>Implementasi Modul Keamanan AAA pada Website GARY</h1>
    <p><strong>Sebuah Website untuk komunitas GARY di IPB</strong><br/>
    Departemen Ilmu Komputer - IPB University<br/>
    </a></p>
    <p>Disusun oleh:</p>
    <table align="center" style="margin-top: 1rem; text-align: left; border-collapse: collapse;">
      <tr>
        <th style="padding: 6px 16px; border: 1px solid #444;">Nama</th>
        <th style="padding: 6px 16px; border: 1px solid #444;">NIM</th>
      </tr>
      <tr>
        <td style="padding: 6px 16px; border: 1px solid #444;"><strong>Mochamad Aleandre Moulidouane</strong></td>
        <td style="padding: 6px 16px; border: 1px solid #444;"><code>M0403241105</code></td>
      </tr>
      <tr>
        <td style="padding: 6px 16px; border: 1px solid #444;"><strong>Adzkia Muftia Rahman</strong></td>
        <td style="padding: 6px 16px; border: 1px solid #444;"><code>M0403241153</code></td>
      </tr>
      <tr>
        <td style="padding: 6px 16px; border: 1px solid #444;"><strong>Zivanka Aurellia Astadewi Maheswari </strong></td>
        <td style="padding: 6px 16px; border: 1px solid #444;"><code>M0403241111</code></td>
      </tr>
      <tr>
        <td style="padding: 6px 16px; border: 1px solid #444;"><strong>Diara Thufalleasyah Putra</strong></td>
        <td style="padding: 6px 16px; border: 1px solid #444;"><code>M0403241118</code></td>
      </tr>
      <tr>
        <td style="padding: 6px 16px; border: 1px solid #444;"><strong>Nadine Putri Agustin </strong></td>
        <td style="padding: 6px 16px; border: 1px solid #444;"><code>M0403241041</code></td>
      </tr>
    </table>
  </div>
  <br/>
</section>

## Deskripsi

Website komunitas game development GARY IPB (Game Hub, materi, dan panel admin). Sebelumnya halaman admin hanya dijaga satu kode akses yang ikut terbawa ke bundle JavaScript, dan policy database mengizinkan siapa pun mengunggah konten. Proyek ini menambahkan protokol keamanan **AAA** dan kriptografi.

**Aktor:** pengunjung (baca publik) · `member` · `pengurus` (upload konten) · `admin` (kelola role, audit log, dekripsi data).

## Demo Aplikasi

[![Tonton Demo Video](https://img.youtube.com/vi/WuFcR8NIeWg/maxresdefault.jpg)](https://www.youtube.com/watch?v=WuFcR8NIeWg)

> Klik gambar di atas untuk menonton demo Website GARY di YouTube.

## Fitur keamanan

| Aspek | Implementasi |
|---|---|
| **Authentication** | Registrasi dan login via Supabase Auth (password di-hash bcrypt + salt), kebijakan password ≥ 10 karakter, pesan gagal-login generik |
| **Authorization** | RBAC 3 role ditegakkan di database lewat Row Level Security; kolom `role` tidak bisa diubah klien; `ProtectedRoute` + halaman 403 di UI |
| **Accounting** | Tabel `audit_logs` append-only: login, login gagal, logout, perubahan konten, perubahan role, akses data sensitif; dashboard di `/admin/audit` |
| **Data at rest** | NIM dan no. HP dienkripsi **AES-256-GCM** (IV acak 12 byte, AAD = id user) oleh Edge Function `secure-profile` |
| **Data in transit** | HTTPS/TLS (Vercel + Supabase), HSTS, CSP, X-Frame-Options, nosniff |
| **Key management** | Kunci `DATA_ENC_KEY` di Supabase secret, bukan di kode maupun bundle frontend |
| **Validasi server** | Batas 20 MB dan daftar tipe MIME di bucket storage, constraint URL game di database |

### Format Data Terenkripsi

Data profil sensitif disimpan menggunakan algoritma enkripsi AES-256-GCM. Setiap proses enkripsi menghasilkan Initialization Vector (IV) acak sepanjang 12 byte untuk memastikan bahwa data yang sama dapat menghasilkan ciphertext yang berbeda.

Data hasil enkripsi disimpan menggunakan format berikut:

`v1.<iv-base64>.<ciphertext-tag-base64>`

Format tersebut terdiri dari:

- **v1**: Penanda versi format data terenkripsi.
- **iv-base64**: Initialization Vector (IV) yang telah dikodekan menggunakan Base64.
- **ciphertext-tag-base64**: Data hasil enkripsi beserta authentication tag yang telah dikodekan menggunakan Base64.

Penanda versi digunakan untuk mengidentifikasi format data terenkripsi dan memudahkan pengembangan apabila terdapat perubahan atau pembaruan pada mekanisme enkripsi di masa mendatang.

## Arsitektur

```mermaid
flowchart LR
  B["Browser<br/>React + Vite"] -- "HTTPS" --> V["Vercel<br/>static + security headers"]
  B -- "HTTPS + JWT" --> S[("Supabase<br/>Auth · Postgres + RLS · Storage")]
  B -- "HTTPS + JWT" --> F["Edge Function<br/>secure-profile (AES-256-GCM)"]
  F -- "JWT user, RLS berlaku" --> S
  F -- "service role: tulis audit_logs" --> S
  K[("Secret DATA_ENC_KEY")] --> F
```

## Struktur repository

```
src/          kode aplikasi (halaman, komponen, AuthContext, ProtectedRoute)
db/           schema.sql, security.sql (RLS, audit, trigger), seed.sql
kriptografi/     functions/secure-profile (modul kriptografi AES-GCM)
tests/        crypto/ (unit test), security/ (uji RLS), perf/ (benchmark)
docs/         laporan PDF, diagram, slide
```

## Prasyarat

Node.js 20+, akun Supabase, Supabase CLI (`npm i -g supabase`), akun Vercel (untuk deploy).

## Instalasi dan menjalankan

1. `npm ci`
2. Salin `.env.example` menjadi `.env.local`, isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` (Supabase > Project Settings > API).
3. Supabase SQL Editor: jalankan `db/schema.sql`, lalu `db/security.sql`, lalu (opsional) `db/seed.sql`.
4. Supabase Auth: aktifkan Email, set panjang password minimum 10; untuk demo matikan "Confirm email".
5. Kunci enkripsi dan Edge Function:
   ```bash
   supabase login && supabase link --project-ref <ref-proyek>
   supabase secrets set DATA_ENC_KEY=$(openssl rand -base64 32)
   supabase functions deploy secure-profile
   ```
6. `npm run dev`, buka http://localhost:5173
7. Buat admin pertama: daftar lewat `/register`, lalu di SQL Editor
   `update public.profiles set role = 'admin' where email = '<email-kamu>';`

## Akun demo (data dummy)

Buat akun berikut lewat `/register`, lalu atur role seperti langkah 7 (pengurus dan admin).
**Hapus akun demo setelah penilaian** karena situs production bersifat publik.

| Role | Email | Password |
|---|---|---|
| member | member.demo@gary-demo.test | `DemoMember-2026` |
| pengurus | pengurus.demo@gary-demo.test | `DemoPengurus-2026` |
| admin | admin.demo@gary-demo.test | `DemoAdmin-2026` |

## Menjalankan pengujian

```bash
node tests/crypto/aes-gcm.test.mjs        # unit test kripto
# uji keamanan RLS dan kinerja butuh variabel lingkungan, lihat header tiap file:
node tests/security/rls-tests.mjs         # hasil: tests/security/last-run.md
node tests/perf/benchmark.mjs             # hasil: tests/perf/last-run.md



