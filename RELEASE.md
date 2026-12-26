# 🚀 SiLapor Mobile v1.0

**SiLapor Mobile** adalah aplikasi mobile (Expo / React Native) untuk pengelolaan laporan kuliah dengan backend **Supabase** (PostgreSQL + Auth + RLS).

## ✨ Fitur utama

- **Auth & Routing**
  - Login dengan Supabase Auth
  - Penyimpanan token aman via `expo-secure-store`
  - Route guard untuk membatasi akses berdasarkan role
- **Modul Teknisi**
  - Dashboard teknisi + halaman daftar teknisi
  - Alur pembuatan akun teknisi (termasuk input **prodi** saat daftar)
- **Modul Admin**
  - Dashboard admin
  - Kelola akun (admin / teknisi) dan pembuatan akun teknisi
- **Modul 5 – Device Access**
  - Akses kamera (`expo-camera`, `expo-image-picker`)
  - Deteksi lokasi GPS (`expo-location`, `expo-device`)
  - Pemilihan file dokumen (`expo-document-picker`)
- **Modul 1–4 – Laporan & Data**
  - Buat laporan, kategori, detail laporan
  - Laporan di cloud dengan row-level security (RLS) di Supabase
  - Data prodi tampil di beranda dan halaman Tentang
- **Modul 3 – Info Cuaca**
  - Widget cuaca diringkas menjadi info suhu kecil di footer beranda
- **Modul 6 – UI/UX**
  - Filter default halaman teknisi diarahkan ke status **pending**

## 🛠️ Teknologi

- Expo SDK 58, expo-router, React Native 0.88, React 19
- Supabase (`@supabase/supabase-js`), SQL schema & admin scripts (`supabase_schema.sql`, `supabase_admin.sql`)
- TypeScript

## 📁 Struktur

```
app/               # route (auth, (app), (auth), tentang)
lib/               # supabase client & notificationService
context/           # auth context
components/        # reusable UI
docs/              # dokumentasi modul
```

## Cara menjalankan

```bash
npm install
npm start        # expo start (Android / iOS / Web)
```
