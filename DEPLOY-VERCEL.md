# Menyiapkan NEXORA Online (Vercel + Supabase)

Dokumen ini menyiapkan hosting web NEXORA. APK Android dan aplikasi Windows dibuat setelah URL produksi NEXORA tersedia.

## Sebelum mulai

- Pastikan project Supabase NEXORA yang sekarang masih aktif.
- Jangan menjalankan ulang seluruh file SQL/schema pada database yang sudah dipakai. Pertahankan database yang ada.
- Siapkan nilai `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` dari Supabase Project Settings → API.
- Jangan pernah memasukkan `service_role` key ke frontend, GitHub, atau file ZIP yang dibagikan.

## 1. Siapkan source untuk GitHub

1. Ekstrak ZIP project ini.
2. Periksa bahwa `.env.local`, `node_modules`, dan `.next` tidak ikut di dalam ZIP.
3. Buat repository GitHub baru dengan akses **Private**.
4. Upload isi folder project (folder `nexora-starter`-nya, bukan folder pembungkus tambahan) ke repository.
5. Pastikan `.env.local` tidak diunggah. `.gitignore` pada project ini mengabaikan semua file `.env*` kecuali `.env.example`.

## 2. Deploy ke Vercel

1. Masuk ke Vercel dan pilih untuk menambahkan project baru dari repository GitHub.
2. Pilih repository NEXORA yang baru dibuat.
3. Biarkan Vercel mendeteksi Next.js secara otomatis.
4. Di Project Settings → Environment Variables, tambahkan dua variabel berikut untuk Production, Preview, dan Development bila diperlukan:
   - `NEXT_PUBLIC_SUPABASE_URL` = URL project Supabase yang sedang dipakai NEXORA.
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = publishable/anon key dari project Supabase yang sama.
5. Deploy. Catat URL HTTPS yang diberikan Vercel.

## 3. Atur Supabase untuk domain online

Di Supabase → Authentication → URL Configuration:

- Site URL: isi dengan URL produksi Vercel NEXORA.
- Redirect URLs: tambahkan URL produksi NEXORA dan URL localhost yang masih dipakai saat development, misalnya `http://localhost:3000/**`.

Jangan menghapus URL lama yang masih diperlukan. Setelah domain khusus tersedia, tambahkan domain tersebut ke Site URL/Redirect URLs sesuai kebutuhan.

## 4. Tes sebelum membuat aplikasi

Tes di browser menggunakan URL HTTPS produksi:

- Login dan logout dengan akun NEXORA yang sudah ada.
- Profil dan username tampil dengan benar.
- Music Player dapat melakukan pencarian.
- Friends & Chat dan Voice Rooms dapat memuat data.
- NEXORA Cloud dapat menampilkan file akun sendiri dan tidak menampilkan file akun lain.
- Login streak masih memakai RPC Supabase yang sama.

Jangan menganggap deployment berhasil hanya karena halaman depan terbuka. Semua fitur di atas perlu diuji.

## 5. Tahap aplikasi Android dan Windows

Project menggunakan Next.js server features (Server Components, cookies, dan API route pencarian musik), jadi jangan mengaktifkan `output: "export"` tanpa mengubah arsitektur aplikasi.

Tauri 2 mendukung `frontendDist` berupa URL HTTPS remote. Setelah URL produksi NEXORA final dan lolos tes, shell Tauri Android dan Windows dapat diarahkan ke URL tersebut. Dengan pendekatan ini kedua aplikasi membuka layanan web NEXORA yang sama dan memakai Supabase yang sama.

APK/EXE belum dibuat pada tahap hosting ini. Build final baru dapat dilakukan setelah URL produksi dipastikan dan lingkungan build Android/Windows disiapkan.
