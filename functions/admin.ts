// =============================================
// ADMIN SERVICE — Laporan tahunan & kelola akun
// Izin admin ditegakkan di database, lihat supabase_admin.sql
// =============================================

import { createProvisioningClient, supabase } from "../lib/supabase";
import { dummyCategories, dummyLocations } from "../constants/data";
import { ReportStatus, UserProfile } from "../types";
import { getCategoryColor } from "./kategori";

interface AnnualReportRow {
  category_id: number;
  location_id: number;
  status: ReportStatus;
  created_at: string;
}

export interface CountItem {
  id: number;
  name: string;
  count: number;
}

export interface CategorySlice extends CountItem {
  color: string;
}

export interface AnnualSummary {
  total: number;
  byStatus: Record<ReportStatus, number>;
  byCategory: CategorySlice[];
  byLocation: CountItem[];
  byMonth: number[];
}

export interface NewTechnicianInput {
  fullName: string;
  employeeId: string;
  email: string;
  password: string;
}

const PAGE_SIZE = 1000;
const UNKNOWN_COLOR = "#94a3b8";

function toAdminError(error: { code?: string; message: string }): Error {
  // 42P01/PGRST205: tabel belum ada, PGRST202: fungsi belum ada
  if (["42P01", "PGRST205", "PGRST202"].includes(error.code ?? "")) {
    return new Error(
      "Database belum siap untuk fitur admin. Jalankan supabase_admin.sql di SQL Editor Supabase."
    );
  }
  return new Error(error.message);
}

// Supabase membatasi 1000 baris per request, jadi data diambil per halaman
async function fetchAllPages<T>(
  fetchPage: (
    from: number,
    to: number
  ) => PromiseLike<{
    data: unknown[] | null;
    error: { code?: string; message: string } | null;
  }>
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await fetchPage(from, from + PAGE_SIZE - 1);
    if (error) throw toAdminError(error);
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

export function summarizeAnnualReports(rows: AnnualReportRow[]): AnnualSummary {
  const byStatus: Record<ReportStatus, number> = {
    pending: 0,
    in_progress: 0,
    resolved: 0,
    rejected: 0,
  };
  const byMonth = new Array<number>(12).fill(0);
  const categoryCounts = new Map<number, number>();
  const locationCounts = new Map<number, number>();

  for (const row of rows) {
    byStatus[row.status] += 1;
    byMonth[new Date(row.created_at).getMonth()] += 1;
    categoryCounts.set(
      row.category_id,
      (categoryCounts.get(row.category_id) ?? 0) + 1
    );
    locationCounts.set(
      row.location_id,
      (locationCounts.get(row.location_id) ?? 0) + 1
    );
  }

  // Urutan kategori tetap agar warna yang bersebelahan di pie chart mudah dibedakan
  const byCategory: CategorySlice[] = dummyCategories.map((category, index) => ({
    id: category.id,
    name: category.name,
    count: categoryCounts.get(category.id) ?? 0,
    color: getCategoryColor(index),
  }));
  const knownCount = byCategory.reduce((sum, item) => sum + item.count, 0);
  if (rows.length > knownCount) {
    byCategory.push({
      id: 0,
      name: "Lainnya",
      count: rows.length - knownCount,
      color: UNKNOWN_COLOR,
    });
  }

  const byLocation = Array.from(locationCounts, ([id, count]) => ({
    id,
    count,
    name: dummyLocations.find((l) => l.id === id)?.name ?? "Lokasi lain",
  })).sort((a, b) => b.count - a.count);

  return { total: rows.length, byStatus, byCategory, byLocation, byMonth };
}

export async function fetchAnnualSummary(year: number): Promise<AnnualSummary> {
  const start = new Date(year, 0, 1).toISOString();
  const end = new Date(year + 1, 0, 1).toISOString();

  const rows = await fetchAllPages<AnnualReportRow>((from, to) =>
    supabase
      .from("reports")
      .select("category_id, location_id, status, created_at")
      .gte("created_at", start)
      .lt("created_at", end)
      .order("created_at")
      .order("id")
      .range(from, to)
  );
  return summarizeAnnualReports(rows);
}

export async function fetchFirstReportYear(): Promise<number | null> {
  const { data, error } = await supabase
    .from("reports")
    .select("created_at")
    .order("created_at")
    .limit(1);
  if (error) throw toAdminError(error);
  return data?.[0] ? new Date(data[0].created_at).getFullYear() : null;
}

export async function fetchAccounts(): Promise<UserProfile[]> {
  return fetchAllPages<UserProfile>((from, to) =>
    supabase
      .from("user_profiles")
      .select("*")
      .order("full_name")
      .order("id")
      .range(from, to)
  );
}

export async function setAccountSuspended(
  userId: string,
  suspended: boolean,
  reason?: string
): Promise<UserProfile> {
  const { data, error } = await supabase.rpc("admin_set_suspension", {
    p_user_id: userId,
    p_suspended: suspended,
    p_reason: reason?.trim() || null,
  });
  if (error) throw toAdminError(error);
  return data as UserProfile;
}

export async function createTechnicianAccount(
  input: NewTechnicianInput
): Promise<UserProfile> {
  const { data, error } = await createProvisioningClient().auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      data: {
        full_name: input.fullName.trim(),
        nim_nidn: input.employeeId.trim(),
        role: "teknisi",
      },
    },
  });

  // identities kosong = email sudah terdaftar (Supabase menyamarkannya sebagai sukses)
  if (
    error?.code === "user_already_exists" ||
    (data.user && data.user.identities?.length === 0)
  ) {
    throw new Error("Email ini sudah terdaftar. Gunakan email lain.");
  }
  if (error) throw new Error(error.message);
  if (!data.user) throw new Error("Akun gagal dibuat. Coba lagi.");

  const { data: profile, error: roleError } = await supabase.rpc(
    "admin_set_technician",
    { p_user_id: data.user.id }
  );
  if (roleError) throw toAdminError(roleError);
  return profile as UserProfile;
}
