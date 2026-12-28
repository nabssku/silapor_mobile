-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.

CREATE TABLE public.reports (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  title text NOT NULL,
  description text NOT NULL,
  category_id integer NOT NULL,
  location_id integer NOT NULL,
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'in_progress'::text, 'resolved'::text, 'rejected'::text])),
  priority text NOT NULL DEFAULT 'sedang'::text CHECK (priority = ANY (ARRAY['rendah'::text, 'sedang'::text, 'tinggi'::text])),
  reporter_name text,
  reporter_nim text,
  reporter_email text,
  reporter_role text DEFAULT 'mahasiswa'::text,
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  latitude double precision,
  longitude double precision,
  location_accuracy double precision,
  photo_uri text,
  attachment_name text,
  attachment_size bigint,
  attachment_mime_type text,
  attachment_uri text,
  CONSTRAINT reports_pkey PRIMARY KEY (id),
  CONSTRAINT reports_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
CREATE TABLE public.user_push_tokens (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  expo_push_token text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'mahasiswa'::text CHECK (role = ANY (ARRAY['mahasiswa'::text, 'dosen'::text, 'admin'::text, 'teknisi'::text])),
  platform text,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT user_push_tokens_pkey PRIMARY KEY (id),
  CONSTRAINT user_push_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
CREATE TABLE public.user_profiles (
  id uuid NOT NULL,
  email text,
  full_name text NOT NULL DEFAULT 'Tanpa Nama'::text,
  nim_nidn text,
  prodi text,
  role text NOT NULL DEFAULT 'mahasiswa'::text CHECK (role = ANY (ARRAY['mahasiswa'::text, 'dosen'::text, 'teknisi'::text, 'admin'::text])),
  is_suspended boolean NOT NULL DEFAULT false,
  suspended_reason text,
  suspended_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT user_profiles_pkey PRIMARY KEY (id),
  CONSTRAINT user_profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id)
);