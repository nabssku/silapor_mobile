-- =============================================
-- DASHBOARD ADMIN - SILAPOR
-- Jalankan SETELAH supabase_schema.sql, di Supabase Dashboard -> SQL Editor.
-- Aman dijalankan berulang kali.
--
-- Role & status akun disimpan di tabel user_profiles, bukan di user_metadata,
-- karena user_metadata bisa diubah sendiri oleh pemilik akun.
-- =============================================

BEGIN;

-- 1. Tabel profil akun
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT NOT NULL DEFAULT 'Tanpa Nama',
  nim_nidn TEXT,
  prodi TEXT,
  role TEXT NOT NULL DEFAULT 'mahasiswa'
    CHECK (role IN ('mahasiswa', 'dosen', 'teknisi', 'admin')),
  is_suspended BOOLEAN NOT NULL DEFAULT false,
  suspended_reason TEXT,
  suspended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Akun yang mendaftar sendiri hanya boleh mahasiswa atau dosen.
--    Teknisi dibuat admin, admin ditetapkan lewat SQL (lihat bagian 8).
CREATE OR REPLACE FUNCTION public.silapor_handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, email, full_name, nim_nidn, prodi, role, created_at)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1), 'Tanpa Nama'),
    NULLIF(trim(NEW.raw_user_meta_data->>'nim_nidn'), ''),
    NULLIF(trim(NEW.raw_user_meta_data->>'prodi'), ''),
    CASE WHEN NEW.raw_user_meta_data->>'role' = 'dosen' THEN 'dosen' ELSE 'mahasiswa' END,
    COALESCE(NEW.created_at, now())
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS silapor_on_auth_user_created ON auth.users;
CREATE TRIGGER silapor_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.silapor_handle_new_user();

-- 3. Isi profil untuk akun lama. Teknisi lama tetap teknisi.
INSERT INTO public.user_profiles (id, email, full_name, nim_nidn, prodi, role, created_at)
SELECT
  u.id,
  u.email,
  COALESCE(NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''), split_part(u.email, '@', 1), 'Tanpa Nama'),
  NULLIF(trim(u.raw_user_meta_data->>'nim_nidn'), ''),
  NULLIF(trim(u.raw_user_meta_data->>'prodi'), ''),
  CASE WHEN u.raw_user_meta_data->>'role' IN ('dosen', 'teknisi')
    THEN u.raw_user_meta_data->>'role' ELSE 'mahasiswa' END,
  COALESCE(u.created_at, now())
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- 4. Role akun yang sedang login. NULL bila akun ditangguhkan atau belum login.
CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT role FROM public.user_profiles
  WHERE id = auth.uid() AND NOT is_suspended;
$$;

REVOKE ALL ON FUNCTION public.current_app_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_app_role() TO authenticated;

-- 5. RLS profil: baca milik sendiri, admin baca semua.
--    Tidak ada izin tulis dari aplikasi; perubahan hanya lewat fungsi di bagian 7.
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_profiles FROM anon, authenticated;
GRANT SELECT ON public.user_profiles TO authenticated;

DROP POLICY IF EXISTS "Read own profile or all as admin" ON public.user_profiles;
CREATE POLICY "Read own profile or all as admin"
  ON public.user_profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR (SELECT public.current_app_role()) = 'admin');

-- 6. RLS laporan: teknisi & admin melihat dan memperbarui semua laporan.
DROP POLICY IF EXISTS "Staff can view all reports" ON public.reports;
CREATE POLICY "Staff can view all reports"
  ON public.reports FOR SELECT TO authenticated
  USING ((SELECT public.current_app_role()) IN ('teknisi', 'admin'));

DROP POLICY IF EXISTS "Staff can update all reports" ON public.reports;
CREATE POLICY "Staff can update all reports"
  ON public.reports FOR UPDATE TO authenticated
  USING ((SELECT public.current_app_role()) IN ('teknisi', 'admin'))
  WITH CHECK ((SELECT public.current_app_role()) IN ('teknisi', 'admin'));

-- RESTRICTIVE: wajib lolos bersama policy lain yang sudah ada. Memblokir akun
-- yang ditangguhkan (role NULL) dan akun yang mengaku teknisi lewat metadata.
DROP POLICY IF EXISTS "Active accounts only" ON public.reports;
CREATE POLICY "Active accounts only"
  ON public.reports AS RESTRICTIVE FOR ALL TO authenticated
  USING (
    (SELECT public.current_app_role()) IN ('teknisi', 'admin')
    OR (user_id = auth.uid() AND (SELECT public.current_app_role()) IS NOT NULL)
  )
  WITH CHECK (
    (SELECT public.current_app_role()) IN ('teknisi', 'admin')
    OR (user_id = auth.uid() AND (SELECT public.current_app_role()) IS NOT NULL)
  );

-- 7a. Tangguhkan / aktifkan kembali akun pelapor atau teknisi
CREATE OR REPLACE FUNCTION public.admin_set_suspension(
  p_user_id UUID,
  p_suspended BOOLEAN,
  p_reason TEXT DEFAULT NULL
)
RETURNS public.user_profiles
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_target public.user_profiles;
BEGIN
  IF public.current_app_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Hanya admin yang dapat mengubah status akun.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_target FROM public.user_profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akun tidak ditemukan.';
  END IF;
  IF v_target.role = 'admin' THEN
    RAISE EXCEPTION 'Akun admin tidak dapat ditangguhkan.';
  END IF;

  UPDATE public.user_profiles
  SET is_suspended = p_suspended,
      suspended_reason = CASE WHEN p_suspended THEN NULLIF(trim(p_reason), '') END,
      suspended_at = CASE WHEN p_suspended THEN now() END
  WHERE id = p_user_id
  RETURNING * INTO v_target;

  -- Supabase Auth menolak login & refresh token selama banned_until belum lewat
  UPDATE auth.users
  SET banned_until = CASE WHEN p_suspended THEN now() + interval '100 years' END
  WHERE id = p_user_id;

  -- Hentikan push notification ke perangkat akun yang ditangguhkan (Modul 6)
  IF p_suspended AND to_regclass('public.user_push_tokens') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.user_push_tokens WHERE user_id::text = $1' USING p_user_id::text;
  END IF;

  RETURN v_target;
END;
$$;

-- 7b. Jadikan akun yang baru didaftarkan admin sebagai teknisi
CREATE OR REPLACE FUNCTION public.admin_set_technician(p_user_id UUID)
RETURNS public.user_profiles
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_target public.user_profiles;
BEGIN
  IF public.current_app_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Hanya admin yang dapat menambahkan teknisi.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.user_profiles SET role = 'teknisi'
  WHERE id = p_user_id AND role <> 'admin'
  RETURNING * INTO v_target;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Email ini sudah terdaftar atau akun tidak ditemukan.';
  END IF;

  -- Admin sudah memastikan identitasnya, jadi tidak perlu konfirmasi email
  UPDATE auth.users
  SET email_confirmed_at = COALESCE(email_confirmed_at, now())
  WHERE id = p_user_id;

  RETURN v_target;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_suspension(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_technician(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_suspension(UUID, BOOLEAN, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_technician(UUID) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- =============================================
-- 8. ADMIN PERTAMA
-- Daftarkan akunnya lewat aplikasi, ganti email di bawah, lalu jalankan baris ini:
--
-- UPDATE public.user_profiles SET role = 'admin' WHERE email = 'email-admin@contoh.com';
-- =============================================
