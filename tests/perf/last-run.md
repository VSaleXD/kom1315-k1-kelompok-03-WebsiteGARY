# Hasil Benchmark Kinerja Modul Keamanan

- Waktu: 2026-11-30T02:37:32.928Z
- Node: v24.15.0 | win32 10.0.26200 | CPU: AMD Ryzen 7 8845HS w/ Radeon 780M Graphics
- Iterasi: baca N=30, login N=8, tulis N=10, paralel=20
- Satuan: milidetik (ms). Waktu jaringan ke Supabase ikut terukur.

| Skenario | n | rata-rata | p50 | p95 | min | maks |
|---|---|---|---|---|---|---|
| AES-256-GCM enkripsi 1 nilai (lokal) | 1000 | 0.085 | 0.071 | 0.144 | 0.039 | 0.881 |
| AES-256-GCM dekripsi 1 nilai (lokal) | 1000 | 0.076 | 0.060 | 0.134 | 0.036 | 0.823 |
| Login (signInWithPassword) | 8 | 138.8 | 138.5 | 147.0 | 132.1 | 147.0 |
| Baca games - anon (baseline, tanpa JWT) | 30 | 52.1 | 47.0 | 71.0 | 36.6 | 79.1 |
| Baca games - member (JWT + RLS) | 30 | 48.1 | 40.8 | 75.3 | 34.9 | 134.1 |
| Baca profil sendiri - member (RLS profiles) | 30 | 46.4 | 39.5 | 79.7 | 37.2 | 127.0 |
| Baca audit_logs 50 baris - admin (RLS + app_role()) | 30 | 48.8 | 44.2 | 69.9 | 38.8 | 70.7 |
| Tambah game - pengurus (RLS insert + trigger audit) | 10 | 51.8 | 41.0 | 84.9 | 37.7 | 84.9 |
| Hapus game - admin (RLS delete + trigger audit) | 10 | 43.0 | 41.2 | 50.7 | 36.6 | 50.7 |
| 20 request paralel baca games - member (per request) | 60 | 130.6 | 67.5 | 357.4 | 37.8 | 360.0 |
| 20 request paralel baca games - member (waktu total, 3 ronde) | 3 | 185.2 | 108.2 | 360.4 | 87.1 | 360.4 |

- Selisih rata-rata baca games member vs anon: -4.053 ms (JWT + RLS; noise jaringan ikut berpengaruh).
- Enkripsi 1 nilai: 0.085 ms, dekripsi: 0.076 ms rata-rata (lokal). Dibanding latensi jaringan, biaya kripto tidak signifikan.
