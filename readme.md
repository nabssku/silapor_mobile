# SiLapor Mobile

Aplikasi mobile (Expo / React Native) untuk pengelolaan laporan kuliah dengan backend Supabase.

## Download

| Versi | OS | Keterangan | Unduh |
|---|---|---|---|
| v1.0.0 | Android | Initial release | [SiLapor.v1.0.0.apk](https://github.com/nabssku/silapor_mobile/releases/download/v1.0.0/SiLapor.v1.0.0.apk) |

## Fitur

- Auth Supabase + SecureStore, route guard
- Dashboard admin & teknisi, kelola akun & pembuatan akun teknisi
- Admin dapat CRUD kategori kerusakan & lokasi kampus (tersimpan di Supabase)
- Modul device access: kamera, GPS, file dokumen
- Laporan di cloud dengan RLS di Supabase
- Dukungan offline: baca cache tersimpan & antrean laporan baru otomatis sinkron saat online
- Info cuaca ringkas di footer beranda

## Mode Offline

- Cache disimpan per akun di AsyncStorage dan dihapus saat logout / ganti akun:
  - profil akun, katalog kategori & lokasi, serta statistik laporan
  - halaman pertama daftar laporan per kombinasi filter (maks. 10 kombinasi)
  - detail laporan lengkap yang pernah dibuka (maks. 50 laporan)
  - antrean laporan offline yang belum terkirim
- Laporan baru tetap bisa dibuat saat offline (foto & lampiran disalin ke penyimpanan permanen aplikasi). Laporan masuk antrean dengan status "Menunggu Sinkronisasi" dan dikirim otomatis satu per satu saat koneksi kembali, aplikasi dibuka, atau kembali aktif. ID laporan dibuat di perangkat agar retry tidak menghasilkan data ganda.
- Detail laporan offline: jika belum pernah dibuka, memakai data kartu daftar yang tersimpan (tanpa foto/GPS/lampiran); jika belum pernah tersimpan sama sekali akan muncul pesan bahwa laporan belum tersedia untuk akses offline.
- Batas offline: ubah status/hapus laporan, CRUD kategori & lokasi, kelola akun, serta login/daftar tetap membutuhkan koneksi internet.
- Modul native baru (`@react-native-community/netinfo` & `@react-native-async-storage/async-storage`) membutuhkan build ulang APK (`npx expo prebuild` / EAS build / `npx expo run:android`).

## Setup Database

Jalankan SQL berikut di Supabase Dashboard -> SQL Editor secara berurutan:

1. `supabase_admin.sql` — profil, role, dan RLS admin.
2. `supabase_master_data.sql` — tabel `categories` & `locations`, seed data awal, RLS, dan foreign key laporan.
3. `supabase_reports_performance.sql` — index daftar laporan + RPC agregat (statistik, jumlah per kategori/lokasi, ringkasan tahunan). Jalankan setelah data laporan (termasuk impor CSV) masuk.
