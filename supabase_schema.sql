-- =============================================
-- SKEMA DATABASE & ROW LEVEL SECURITY (RLS) - SILAPOR
-- Jalankan di Supabase Dashboard -> SQL Editor -> New query -> Run
-- =============================================

-- 1. Buat tabel reports
CREATE TABLE IF NOT EXISTS public.reports (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL DEFAULT auth.uid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category_id INTEGER NOT NULL,
  location_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'resolved', 'rejected')),
  priority TEXT NOT NULL DEFAULT 'sedang' CHECK (priority IN ('rendah', 'sedang', 'tinggi')),
  reporter_name TEXT,
  reporter_nim TEXT,
  reporter_email TEXT,
  reporter_role TEXT DEFAULT 'mahasiswa',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. Aktifkan Row Level Security (RLS)
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- 3. Isolasi akses CRUD berdasarkan auth.uid() dari token JWT pengguna
DROP POLICY IF EXISTS "Users can view own reports" ON public.reports;
CREATE POLICY "Users can view own reports"
  ON public.reports FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own reports" ON public.reports;
CREATE POLICY "Users can insert own reports"
  ON public.reports FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own reports" ON public.reports;
CREATE POLICY "Users can update own reports"
  ON public.reports FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own reports" ON public.reports;
CREATE POLICY "Users can delete own reports"
  ON public.reports FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- 4. MODUL 5 — DEVICE ACCESS (GPS, Kamera, Document Picker)
-- Kolom opsional untuk menyimpan hasil akses perangkat pada laporan.
-- Aman dijalankan berulang kali (IF NOT EXISTS). RLS di atas tetap berlaku.
-- =============================================
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS location_accuracy DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS photo_uri TEXT,
  ADD COLUMN IF NOT EXISTS attachment_name TEXT,
  ADD COLUMN IF NOT EXISTS attachment_size BIGINT,
  ADD COLUMN IF NOT EXISTS attachment_mime_type TEXT,
  ADD COLUMN IF NOT EXISTS attachment_uri TEXT;

-- Paksa PostgREST memuat ulang skema agar kolom baru langsung dikenali
NOTIFY pgrst, 'reload schema';

-- =============================================
-- 5. STORAGE FOTO BUKTI
-- Bucket publik: siapa pun yang punya URL foto bisa melihatnya (termasuk teknisi).
-- Upload dan hapus hanya boleh di folder milik sendiri: <user_id>/<nama file>.
-- Aman dijalankan berulang kali.
-- =============================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'report-photos', 'report-photos', true, 10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Users can upload own report photos" ON storage.objects;
CREATE POLICY "Users can upload own report photos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'report-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- SELECT dibutuhkan oleh API hapus Storage
DROP POLICY IF EXISTS "Users can view own report photos" ON storage.objects;
CREATE POLICY "Users can view own report photos"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'report-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users can delete own report photos" ON storage.objects;
CREATE POLICY "Users can delete own report photos"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'report-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
