// =============================================
// ADMIN SERVICE — Laporan tahunan & kelola akun
// Izin admin ditegakkan di database, lihat supabase_admin.sql
// =============================================

import { createProvisioningClient, supabase } from "../lib/supabase";
import { getErrorMessage, isNetworkError } from "../lib/network";
import { ReportStatus, UserProfile } from "../types";
import { getCategoryColor } from "./kategori";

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

interface AnnualSummaryRpc {
  total?: number | string;
  byStatus?: Partial<Record<ReportStatus, number | string>>;
  byCategory?: { id: number; name: string; count: number | string }[];
  byLocation?: { id: number; name: string; count: number | string }[];
  byMonth?: (number | string)[];
}

function toSafeCount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toRpcError(error: { code?: string; message: string }): Error {
  // 42P01/PGRST202/42883: fungsi/tabel belum tersedia
  if (["42P01", "PGRST202", "PGRST205", "42883"].includes(error.code ?? "")) {
    return new Error(
      "Database belum siap untuk ringkasan laporan. Jalankan supabase_reports_performance.sql di SQL Editor Supabase."
    );
  }
  if (isNetworkError(error)) {
    return new Error(getErrorMessage(error, "Gagal memuat ringkasan laporan."));
  }
  return new Error(error.message);
}

function toAdminError(error: { code?: string; message: string }): Error {
  // 42P01/PGRST205: tabel belum ada, PGRST202: fungsi belum ada
  if (["42P01", "PGRST205", "PGRST202"].includes(error.code ?? "")) {
    return new Error(
      "Database belum siap untuk fitur admin. Jalankan supabase_admin.sql di SQL Editor Supabase."
    );
  }
  if (isNetworkError(error)) {
    return new Error(getErrorMessage(error, "Butuh koneksi internet untuk memproses data admin."));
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

export async function fetchAnnualSummary(year: number): Promise<AnnualSummary> {
  // Agregasi dilakukan di database agar tidak perlu menarik ribuan baris laporan
  const { data, error } = await supabase.rpc("get_annual_report_summary", {
    p_year: year,
  });

  if (error) throw toRpcError(error);

  const raw = (data ?? {}) as AnnualSummaryRpc;
  const byStatus: Record<ReportStatus, number> = {
    pending: toSafeCount(raw.byStatus?.pending),
    in_progress: toSafeCount(raw.byStatus?.in_progress),
    resolved: toSafeCount(raw.byStatus?.resolved),
    rejected: toSafeCount(raw.byStatus?.rejected),
  };

  // Urutan kategori tetap agar warna yang bersebelahan di pie chart mudah dibedakan
  const byCategory: CategorySlice[] = (raw.byCategory ?? []).map(
    (item, index) => ({
      id: Number(item.id),
      name: item.name,
      count: toSafeCount(item.count),
      color: getCategoryColor(index),
    })
  );

  const byLocation: CountItem[] = (raw.byLocation ?? []).map((item) => ({
    id: Number(item.id),
    name: item.name,
    count: toSafeCount(item.count),
  }));

  const byMonth = Array.from({ length: 12 }, (_, index) =>
    toSafeCount(raw.byMonth?.[index])
  );

  return {
    total: toSafeCount(raw.total),
    byStatus,
    byCategory,
    byLocation,
    byMonth,
  };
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
  if (error) {
    throw new Error(
      isNetworkError(error)
        ? getErrorMessage(error, "Butuh koneksi internet.")
        : error.message
    );
  }
  if (!data.user) throw new Error("Akun gagal dibuat. Coba lagi.");

  const { data: profile, error: roleError } = await supabase.rpc(
    "admin_set_technician",
    { p_user_id: data.user.id }
  );
  if (roleError) throw toAdminError(roleError);
  return profile as UserProfile;
}
