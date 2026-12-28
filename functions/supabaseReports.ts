// =============================================
// SUPABASE REPORTS SERVICE — Modul 4: Cloud PostgreSQL CRUD & RLS
// =============================================

import { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { isNetworkError, OFFLINE_MESSAGE } from "../lib/network";
import { removeReportPhoto, uploadReportPhoto } from "./reportPhotos";
import {
  Category,
  DeviceLocation,
  Location,
  Report,
  ReportAttachment,
  ReportPriority,
  ReportStatus,
  UserRole,
} from "../types";

export interface ReportRow {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category_id: number;
  location_id: number;
  status: ReportStatus;
  priority: ReportPriority;
  reporter_name: string | null;
  reporter_nim: string | null;
  reporter_email: string | null;
  reporter_role: string | null;
  notes: string | null;
  // Modul 5 — Device Access (nullable, lihat supabase_schema.sql bagian 4)
  latitude?: number | null;
  longitude?: number | null;
  location_accuracy?: number | null;
  photo_uri?: string | null;
  attachment_name?: string | null;
  attachment_size?: number | null;
  attachment_mime_type?: string | null;
  attachment_uri?: string | null;
  category?: Category | null;
  location?: Location | null;
  created_at: string;
  updated_at: string;
}

// Relasi many-to-one dari foreign key reports.category_id / location_id
const JOINED_CATALOG_SELECT =
  "category:categories(id, name, description), location:locations(id, name, description)";

// Detail laporan: semua kolom (foto, GPS, attachment) ikut diambil
const REPORT_SELECT = `*, ${JOINED_CATALOG_SELECT}`;

// Daftar/kartu laporan: hanya kolom yang ditampilkan agar payload ringan
const REPORT_LIST_SELECT = [
  "id",
  "user_id",
  "title",
  "description",
  "category_id",
  "location_id",
  "status",
  "priority",
  "reporter_name",
  "reporter_nim",
  "reporter_email",
  "reporter_role",
  "notes",
  "created_at",
  "updated_at",
  JOINED_CATALOG_SELECT,
].join(", ");

export interface ReportCursor {
  createdAt: string;
  id: string;
}

export interface FetchReportsPageParams {
  cursor?: ReportCursor | null;
  limit?: number;
  statuses?: ReportStatus[] | null;
  categoryId?: number | null;
  locationId?: number | null;
  includeCount?: boolean;
}

export interface ReportsPage {
  reports: Report[];
  total: number | null;
  hasMore: boolean;
  nextCursor: ReportCursor | null;
}

export interface CreateReportInput {
  title: string;
  description: string;
  category: Category;
  location: Location;
  priority?: ReportPriority;
  // Modul 5 — Device Access
  gps?: DeviceLocation | null;
  photoUri?: string | null;
  attachment?: ReportAttachment | null;
  /** ID unik dari klien untuk mencegah duplikat saat laporan offline dikirim ulang */
  clientId?: string;
}

const VALID_ROLES: UserRole[] = ["mahasiswa", "dosen", "admin", "teknisi"];

function resolveUserRole(rawRole: unknown): UserRole {
  if (typeof rawRole === "string" && VALID_ROLES.includes(rawRole as UserRole)) {
    return rawRole as UserRole;
  }
  return "mahasiswa";
}

/**
 * Mengonversi baris tabel PostgreSQL `reports` menjadi objek `Report` aplikasi.
 */
export function mapRowToReport(row: ReportRow): Report {
  const category = row.category ?? {
    id: row.category_id,
    name: `Kategori #${row.category_id}`,
    description: null,
  };
  const location = row.location ?? {
    id: row.location_id,
    name: `Lokasi #${row.location_id}`,
    description: null,
  };

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    photoUrl: row.photo_uri ?? null,
    completionPhotoUrl: null,
    gps:
      row.latitude != null && row.longitude != null
        ? {
            latitude: row.latitude,
            longitude: row.longitude,
            accuracy: row.location_accuracy ?? null,
          }
        : null,
    attachment:
      row.attachment_name && row.attachment_uri
        ? {
            name: row.attachment_name,
            size: row.attachment_size ?? null,
            mimeType: row.attachment_mime_type ?? null,
            uri: row.attachment_uri,
          }
        : null,
    status: row.status,
    priority: row.priority,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    category: {
      id: category.id,
      name: category.name,
      description: category.description ?? null,
    },
    location: {
      id: location.id,
      name: location.name,
      description: location.description ?? null,
    },
    reporter: {
      id: row.user_id,
      name: row.reporter_name || "Civitas Akademika",
      nimNidn: row.reporter_nim || "-",
      email: row.reporter_email || "",
      pic: "",
      role: resolveUserRole(row.reporter_role),
      createdAt: row.created_at,
    },
    technician: null,
    notes: row.notes,
  };
}

function formatSupabaseError(error: { code?: string; message: string }): string {
  if (error.code === "42P01" || error.message.includes("public.reports")) {
    return "Tabel 'reports' belum dibuat di Supabase. Jalankan file supabase_schema.sql di SQL Editor Supabase.";
  }
  if (isNetworkError(error)) return OFFLINE_MESSAGE;
  return error.message;
}

export async function fetchReportsPage(
  params: FetchReportsPageParams = {}
): Promise<ReportsPage> {
  const limit = Math.min(Math.max(params.limit ?? 25, 1), 100);

  let query = supabase
    .from("reports")
    .select(
      REPORT_LIST_SELECT,
      params.includeCount ? { count: "exact" } : undefined
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (params.statuses?.length) {
    query = query.in("status", params.statuses);
  }
  if (params.categoryId != null) {
    query = query.eq("category_id", params.categoryId);
  }
  if (params.locationId != null) {
    query = query.eq("location_id", params.locationId);
  }
  if (params.cursor) {
    const { createdAt, id } = params.cursor;
    query = query.or(
      `created_at.lt."${createdAt}",and(created_at.eq."${createdAt}",id.lt."${id}")`
    );
  }

  query = query.limit(limit + 1);

  const { data, error, count } = await query;
  if (error) {
    throw new Error(formatSupabaseError(error));
  }

  const rows = ((data as unknown as ReportRow[] | null) ?? []);
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const reports = pageRows.map(mapRowToReport);
  const lastRow = pageRows[pageRows.length - 1];

  return {
    reports,
    total: typeof count === "number" ? count : null,
    hasMore,
    nextCursor:
      hasMore && lastRow
        ? { createdAt: lastRow.created_at, id: lastRow.id }
        : null,
  };
}

export async function fetchReportById(id: string): Promise<Report | null> {
  if (!id || id.startsWith("temp-")) return null;

  const { data, error } = await supabase
    .from("reports")
    .select(REPORT_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    // 22P02: format UUID tidak valid
    if (error.code === "22P02") return null;
    throw new Error(formatSupabaseError(error));
  }

  return data ? mapRowToReport(data as ReportRow) : null;
}

export async function insertReportToSupabase(
  input: CreateReportInput,
  user: User
): Promise<Report> {
  const fullName =
    (user.user_metadata?.full_name as string | undefined) ||
    user.email?.split("@")[0] ||
    "Civitas Akademika";
  const nimNidn = (user.user_metadata?.nim_nidn as string | undefined) || "-";
  const role = resolveUserRole(user.user_metadata?.role);

  const baseRow: Record<string, unknown> = {
    ...(input.clientId ? { id: input.clientId } : {}),
    user_id: user.id,
    title: input.title.trim(),
    description: input.description.trim(),
    category_id: input.category.id,
    location_id: input.location.id,
    priority: input.priority ?? "sedang",
    status: "pending" as ReportStatus,
    reporter_name: fullName,
    reporter_nim: nimNidn,
    reporter_email: user.email ?? "",
    reporter_role: role,
  };

  // Foto diunggah lebih dulu; jika gagal, laporan tidak disimpan tanpa fotonya
  const photoUrl = input.photoUri
    ? await uploadReportPhoto(input.photoUri, user.id)
    : null;

  // Modul 5 — data hasil akses perangkat (GPS, kamera, document picker)
  const deviceRow = {
    latitude: input.gps?.latitude ?? null,
    longitude: input.gps?.longitude ?? null,
    location_accuracy: input.gps?.accuracy ?? null,
    photo_uri: photoUrl,
    attachment_name: input.attachment?.name ?? null,
    attachment_size: input.attachment?.size ?? null,
    attachment_mime_type: input.attachment?.mimeType ?? null,
    attachment_uri: input.attachment?.uri ?? null,
  };

  let { data, error } = await supabase
    .from("reports")
    .insert([{ ...baseRow, ...deviceRow }])
    .select(REPORT_SELECT)
    .single();

  // Fallback: jika kolom Modul 5 belum ditambahkan di Supabase (PGRST204 =
  // kolom tidak ditemukan), simpan laporan tanpa kolom tersebut agar fitur
  // Modul 4 tetap berjalan. Data perangkat tetap ditampilkan secara lokal.
  // Tidak berlaku untuk laporan berfoto: URL fotonya wajib tersimpan di database.
  let deviceColumnsMissing = false;
  if (error?.code === "PGRST204" && !photoUrl) {
    deviceColumnsMissing = true;
    ({ data, error } = await supabase
      .from("reports")
      .insert([baseRow])
      .select(REPORT_SELECT)
      .single());
  }

  // Retry laporan offline: jika ID klien sudah ada di server (duplikat 23505),
  // anggap laporan sudah tersimpan agar tidak muncul data ganda.
  if (error?.code === "23505" && input.clientId) {
    const existing = await fetchReportById(input.clientId);
    if (existing) {
      await removeReportPhoto(photoUrl);
      return existing;
    }
  }

  if (error || !data) {
    await removeReportPhoto(photoUrl);
    throw new Error(
      error ? formatSupabaseError(error) : "Gagal menyimpan laporan ke cloud"
    );
  }

  const saved = mapRowToReport(data as ReportRow);
  if (deviceColumnsMissing) {
    console.warn(
      "Kolom Modul 5 belum ada di tabel reports. Jalankan bagian 4 di supabase_schema.sql."
    );
    return {
      ...saved,
      gps: input.gps ?? null,
      attachment: input.attachment ?? null,
    };
  }
  return saved;
}

export async function updateReportStatusInSupabase(
  id: string,
  status: ReportStatus
): Promise<Report> {
  const { data, error } = await supabase
    .from("reports")
    .update({
      status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select(REPORT_SELECT)
    .single();

  if (error || !data) {
    throw new Error(
      error ? formatSupabaseError(error) : "Gagal memperbarui status laporan"
    );
  }

  return mapRowToReport(data as ReportRow);
}

export async function deleteReportFromSupabase(id: string): Promise<void> {
  const { data, error } = await supabase
    .from("reports")
    .delete()
    .eq("id", id)
    .select("photo_uri");
  if (error) {
    throw new Error(formatSupabaseError(error));
  }
  await removeReportPhoto(data?.[0]?.photo_uri);
}
