-- =============================================
-- PERFORMA GET LAPORAN - SILAPOR
-- Jalankan setelah data laporan diimpor dan supabase_master_data.sql sudah ada.
-- Aman dijalankan berulang kali.
--
-- Isi file:
-- 1. Index untuk urutan & filter daftar laporan
-- 2. RPC agregat (statistik, kategori, lokasi, dashboard tahunan)
-- =============================================

-- 1. Index daftar laporan (mendukung keyset pagination + filter)
CREATE INDEX IF NOT EXISTS idx_reports_created_at_id
  ON public.reports (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_reports_user_created_at_id
  ON public.reports (user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_reports_status_created_at_id
  ON public.reports (status, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_reports_category_created_at_id
  ON public.reports (category_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_reports_location_created_at_id
  ON public.reports (location_id, created_at DESC, id DESC);

-- 2. Statistik jumlah laporan per status (mengikuti RLS pemanggil)
CREATE OR REPLACE FUNCTION public.get_report_stats()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'total', COUNT(*),
    'pending', COUNT(*) FILTER (WHERE status = 'pending'),
    'in_progress', COUNT(*) FILTER (WHERE status = 'in_progress'),
    'resolved', COUNT(*) FILTER (WHERE status = 'resolved'),
    'rejected', COUNT(*) FILTER (WHERE status = 'rejected')
  )
  FROM public.reports;
$$;

-- 3. Jumlah laporan per kategori (mengikuti RLS pemanggil)
CREATE OR REPLACE FUNCTION public.get_category_report_counts()
RETURNS TABLE (category_id INTEGER, report_count BIGINT)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT r.category_id, COUNT(*)::BIGINT AS report_count
  FROM public.reports r
  GROUP BY r.category_id;
$$;

-- 4. Jumlah laporan per lokasi (mengikuti RLS pemanggil)
CREATE OR REPLACE FUNCTION public.get_location_report_counts()
RETURNS TABLE (location_id INTEGER, report_count BIGINT)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT r.location_id, COUNT(*)::BIGINT AS report_count
  FROM public.reports r
  GROUP BY r.location_id;
$$;

-- 5. Ringkasan dashboard tahunan admin dalam satu respons kecil
CREATE OR REPLACE FUNCTION public.get_annual_report_summary(p_year INTEGER)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH bounds AS (
    SELECT
      make_timestamptz(p_year, 1, 1, 0, 0, 0) AS start_at,
      make_timestamptz(p_year + 1, 1, 1, 0, 0, 0) AS end_at
  ),
  yearly AS (
    SELECT r.*
    FROM public.reports r, bounds b
    WHERE r.created_at >= b.start_at
      AND r.created_at < b.end_at
  ),
  status_counts AS (
    SELECT
      COUNT(*) AS total,
      COUNT(*) FILTER (WHERE status = 'pending') AS pending,
      COUNT(*) FILTER (WHERE status = 'in_progress') AS in_progress,
      COUNT(*) FILTER (WHERE status = 'resolved') AS resolved,
      COUNT(*) FILTER (WHERE status = 'rejected') AS rejected
    FROM yearly
  ),
  category_counts AS (
    SELECT
      c.id,
      c.name,
      COUNT(y.id) AS report_count
    FROM public.categories c
    LEFT JOIN yearly y ON y.category_id = c.id
    GROUP BY c.id, c.name
    ORDER BY c.id
  ),
  location_counts AS (
    SELECT
      l.id,
      l.name,
      COUNT(y.id) AS report_count
    FROM public.locations l
    LEFT JOIN yearly y ON y.location_id = l.id
    GROUP BY l.id, l.name
  ),
  monthly AS (
    SELECT
      m.month,
      COUNT(y.id) AS report_count
    FROM generate_series(1, 12) AS m(month)
    LEFT JOIN yearly y
      ON EXTRACT(MONTH FROM y.created_at)::INTEGER = m.month
    GROUP BY m.month
  )
  SELECT jsonb_build_object(
    'total', (SELECT total FROM status_counts),
    'byStatus', jsonb_build_object(
      'pending', (SELECT pending FROM status_counts),
      'in_progress', (SELECT in_progress FROM status_counts),
      'resolved', (SELECT resolved FROM status_counts),
      'rejected', (SELECT rejected FROM status_counts)
    ),
    'byCategory', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object('id', id, 'name', name, 'count', report_count)
          ORDER BY id
        )
        FROM category_counts
      ),
      '[]'::jsonb
    ),
    'byLocation', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object('id', id, 'name', name, 'count', report_count)
          ORDER BY report_count DESC, id
        )
        FROM location_counts
        WHERE report_count > 0
      ),
      '[]'::jsonb
    ),
    'byMonth', COALESCE(
      (
        SELECT jsonb_agg(report_count ORDER BY month)
        FROM monthly
      ),
      '[]'::jsonb
    )
  );
$$;

-- 6. Hak akses RPC hanya untuk akun login
REVOKE ALL ON FUNCTION public.get_report_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_report_stats() TO authenticated;

REVOKE ALL ON FUNCTION public.get_category_report_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_category_report_counts() TO authenticated;

REVOKE ALL ON FUNCTION public.get_location_report_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_location_report_counts() TO authenticated;

REVOKE ALL ON FUNCTION public.get_annual_report_summary(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_annual_report_summary(INTEGER) TO authenticated;

-- Segarkan statistik planner setelah import data besar
ANALYZE public.reports;

NOTIFY pgrst, 'reload schema';
