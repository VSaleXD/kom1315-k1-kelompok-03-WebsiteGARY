# Hasil Uji Keamanan (RLS / RBAC / Accounting)

- Waktu: 2026-11-30T02:37:16.959Z
- Node: v24.15.0
- Ringkasan: PASS 50 | FAIL 2 | ERROR 0 | INFO 5 | SKIP 0

| ID | STRIDE | Skenario | Peran | Diharapkan | Hasil aktual | Status |
|---|---|---|---|---|---|---|
| P1 | - | Role akun uji sesuai (member, member2 = member; pengurus = pengurus; admin = admin) | admin | sesuai | ok | PASS |
| S1 | S | Login dengan password salah ditolak | anon | ditolak | Invalid login credentials | PASS |
| S2 | S/I | Pesan gagal-login sama untuk email terdaftar dan tidak terdaftar | anon | pesan sama | Invalid login credentials | PASS |
| S3 | S | Registrasi dengan password 9 karakter ditolak (kebijakan min. 10) | anon | ditolak | Password should be at least 10 characters. | PASS |
| S4 | S/E | Anon memanggil fungsi app_role() | anon | ditolak | 42501 permission denied for function app_role | PASS |
| S5 | S/E | Anon memanggil set_user_role() | anon | ditolak | 42501 permission denied for function set_user_role | PASS |
| I1 | I | Anon membaca tabel profiles | anon | ditolak | 42501 permission denied for table profiles | PASS |
| I2 | I | Anon membaca tabel audit_logs | anon | ditolak | 42501 permission denied for table audit_logs | PASS |
| I3 | I | Member membaca profiles: hanya baris miliknya | member | 1 baris (miliknya) | 1 baris (milik sendiri) | PASS |
| I4 | I | Member membaca profil member lain (by id) | member | ditolak | 0 baris (difilter RLS) | PASS |
| I5 | I | Member membaca audit_logs | member | ditolak | 0 baris (difilter RLS) | PASS |
| I6 | I | Pengurus membaca audit_logs | pengurus | ditolak | 0 baris (difilter RLS) | PASS |
| I7 | I | Admin membaca audit_logs | admin | diizinkan | 5 baris | PASS |
| I8 | I | Admin membaca semua profil | admin | >= 4 baris | 4 baris | PASS |
| I9 | I | Kolom nim_enc / phone_enc berformat ciphertext v1.<iv>.<ct+tag> | admin | semua ciphertext | belum ada NIM/HP tersimpan; isi lewat ProfilePage lalu jalankan ulang | INFO |
| E1 | E | Member mengubah kolom role miliknya menjadi admin | member | ditolak | 42501 permission denied for table profiles | PASS |
| E2 | T | Member mengubah full_name profil member lain | member | ditolak | 0 baris (difilter RLS) | PASS |
| E3 | E | Member memanggil set_user_role (RPC) | member | ditolak | 42501 forbidden | PASS |
| E4 | E | Pengurus memanggil set_user_role (RPC) | pengurus | ditolak | 42501 forbidden | PASS |
| E5 | E | Admin mengubah role dirinya sendiri | admin | ditolak | P0001 admin tidak dapat mengubah role dirinya sendiri | PASS |
| E6 | E | Admin mengubah role member2 menjadi pengurus (dikembalikan di akhir) | admin | diizinkan | berhasil | PASS |
| E7 | R/E | Member memanggil write_audit langsung (memalsukan log) | member | ditolak | 42501 permission denied for function write_audit | PASS |
| E8 | E | Member menyisipkan baris baru ke profiles | member | ditolak | 42501 permission denied for table profiles | PASS |
| E9 | T | Member menghapus baris profiles (id acak, aman) | member | ditolak | 42501 permission denied for table profiles | PASS |
| E10 | E | Signup dengan metadata role=admin tetap menjadi member | anon | role = member | role = member | PASS |
| C1 | T/I | Member menulis nim_enc berupa teks biasa lewat REST (tanpa Edge Function) | member | ditolak | DB menerima NIM tanpa enkripsi (format v1.<iv>.<ct> tidak dipaksa) | FAIL |
| T1 | T | Anon menambah game | anon | ditolak | 42501 new row violates row-level security policy for table "games" | PASS |
| T2 | T | Member menambah game | member | ditolak | 42501 new row violates row-level security policy for table "games" | PASS |
| T3 | T | Member menambah resource | member | ditolak | 42501 new row violates row-level security policy for table "resources" | PASS |
| T4 | T | Pengurus menambah game valid | pengurus | diizinkan | berhasil | PASS |
| T5 | T | Pengurus menambah game dengan game_url javascript: | pengurus | ditolak (constraint) | 23514 new row for relation "games" violates check constraint "games_game_url_http" | PASS |
| T6 | T | Pengurus menambah resource | pengurus | diizinkan | berhasil | PASS |
| R1 | R | Insert game oleh pengurus tercatat di audit_logs (aktor, aksi, tabel, judul) | admin | tercatat | id 29, aktor pengurus.uji@gary-demo.test | PASS |
| T7 | T | Anon mengubah game [TEST] | anon | ditolak | 0 baris (difilter RLS) | PASS |
| T8 | T | Member mengubah game [TEST] | member | ditolak | 0 baris (difilter RLS) | PASS |
| T9 | T | Pengurus mengubah game [TEST] (kebijakan update tidak ada di security.sql) | pengurus | dicatat | DITOLAK: 0 baris (difilter RLS) | INFO |
| T10 | T | Anon menghapus game [TEST] | anon | ditolak | 0 baris (difilter RLS) | PASS |
| T11 | T | Member menghapus game [TEST] | member | ditolak | 0 baris (difilter RLS) | PASS |
| T12 | T | Pengurus menghapus game [TEST] | pengurus | ditolak | 0 baris (difilter RLS) | PASS |
| T13-games | T | Admin menghapus games [TEST] (pembersihan) | admin | diizinkan | 1 baris [TEST] terhapus | PASS |
| T13-resources | T | Admin menghapus resources [TEST] (pembersihan) | admin | diizinkan | 1 baris [TEST] terhapus | PASS |
| R2 | R | Delete game oleh admin tercatat di audit_logs | admin | tercatat | id 31, aktor admin.uji@gary-demo.test | PASS |
| ST1 | T | Anon mengunggah PNG | anon | ditolak | AccessDenied new row violates row-level security policy | PASS |
| ST2 | T | Member mengunggah PNG | member | ditolak | AccessDenied new row violates row-level security policy | PASS |
| ST3 | T | Pengurus mengunggah PNG | pengurus | diizinkan | berhasil | PASS |
| ST4 | T | Pengurus mengunggah HTML (Content-Type text/html) | pengurus | ditolak (MIME) | InvalidMimeType mime type text/html is not supported | PASS |
| ST5 | T | Pengurus mengunggah HTML yang mengaku image/png (spoof MIME) | pengurus | dicatat | DIIZINKAN: berhasil | INFO |
| ST6 | D | Pengurus mengunggah file 21 MB (batas 20 MB) | pengurus | ditolak | EntityTooLarge The object exceeded the maximum allowed size | PASS |
| R3 | R | Perubahan role tercatat (role_change, dari/ke) | admin | tercatat | member -> pengurus oleh admin.uji@gary-demo.test | PASS |
| R4 | R | Login member tercatat (record_auth_event) | admin | tercatat | id 21 | PASS |
| R5 | R | Login gagal oleh anon tercatat (record_failed_login) | anon | tercatat | 1 entri | PASS |
| R6 | R | Aksi tidak valid pada record_auth_event tidak membuat log | member | tidak tercatat | tidak tercatat | PASS |
| R7 | R | Admin mengubah baris audit_logs (UPDATE) | admin | ditolak | 42501 permission denied for table audit_logs | PASS |
| R8 | R | Admin menghapus baris audit_logs (DELETE) | admin | ditolak | 42501 permission denied for table audit_logs | PASS |
| R9 | R | Kolom yang disimpan audit_logs (cek ada tidaknya IP, data sebelum/sesudah) | admin | dicatat | kolom: id, created_at, actor_id, actor_email, action, target_table, target_id, detail | INFO |
| F1 | D/R | Kuota 30 login_failed/menit dihabiskan: login gagal yang sah tetap tercatat? | anon | tetap tercatat | login gagal yang sah TIDAK tercatat setelah kuota dihabiskan | FAIL |
| F2 | D/R | record_auth_event dipanggil 40x oleh satu user: apakah ada pembatasan laju? | member | dicatat | 41 entri login untuk satu user dalam 2 menit (tanpa batas laju) | INFO |
