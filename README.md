# NEXORA — starter website

NEXORA: login/register Supabase, dashboard, Music Player, Friends & Chat, Voice Rooms, dan NEXORA Cloud untuk penyimpanan file privat.

## Menjalankan di Windows

1. Ekstrak ZIP ke folder, misalnya `C:\Projects\nexora`.
2. Buka PowerShell di folder proyek.
3. Salin `.env.example` menjadi `.env.local`, lalu isi URL dan publishable/anon key Supabase milik project NEXORA yang sudah digunakan.
4. Jalankan:
   ```powershell
   npm install
   npm run dev
   ```
5. Buka `http://localhost:3000`.

## Database yang sudah ada

Gunakan project Supabase NEXORA yang sama agar akun dan data tetap tersinkron. Jangan menjalankan ulang seluruh schema SQL pada database yang sudah berisi data. File SQL di folder `supabase/` adalah referensi/setup fitur; jalankan hanya migrasi yang memang belum diterapkan dan setelah memastikan isinya.

## Build produksi web

```powershell
npm run build
npm run start
```

Aplikasi menggunakan fitur server Next.js, termasuk autentikasi berbasis cookie dan API route pencarian musik. Karena itu, hosting harus mendukung Next.js server runtime; jangan mengaktifkan static export tanpa mengubah arsitektur.

## Deploy dan aplikasi Android/Windows

Lihat [DEPLOY-VERCEL.md](./DEPLOY-VERCEL.md) untuk panduan menyiapkan deployment online. APK Android dan aplikasi Windows akan dibuat setelah URL HTTPS produksi tersedia dan diuji. Kedua aplikasi akan menggunakan layanan NEXORA online dan project Supabase yang sama.

## Keamanan

- Jangan commit atau membagikan `.env.local`.
- Jangan pernah menaruh Supabase `service_role` key di browser atau aplikasi klien.
- Akses data harus tetap dibatasi oleh Row Level Security (RLS) dan kebijakan Storage Supabase.
