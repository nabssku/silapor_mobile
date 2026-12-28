// =============================================
// REPORT STATS — Agregasi laporan di server (RPC Supabase)
// Menghindari mengambil seluruh baris laporan ke perangkat.
// =============================================

import { supabase } from "../lib/supabase";
import { getErrorMessage, isNetworkError, isOnlineSnapshot } from "../lib/network";
import {
  loadReportCountsCache,
  ReportCountKind,
  saveReportCountsCache,
} from "../lib/offlineStorage";

export interface ReportStats {
  total: number;
  pending: number;
  in_progress: number;
  resolved: number;
  rejected: number;
}

interface CountRow {
  category_id?: number | null;
  location_id?: number | null;
  report_count: number | string | null;
}

function toStatsError(error: { code?: string; message: string }): Error {
  // 42P01/PGRST205: tabel belum ada, PGRST202/42883: fungsi belum ada
  if (["42P01", "PGRST202", "PGRST205", "42883"].includes(error.code ?? "")) {
    return new Error(
      "Fitur statistik laporan belum siap. Jalankan supabase_reports_performance.sql di SQL Editor Supabase."
    );
  }
  if (isNetworkError(error)) {
    return new Error(getErrorMessage(error, "Gagal memuat statistik laporan."));
  }
  return new Error(error.message);
}

function toSafeNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function fetchReportStats(): Promise<ReportStats> {
  const { data, error } = await supabase.rpc("get_report_stats");
  if (error) throw toStatsError(error);

  const raw = (data ?? {}) as Partial<Record<keyof ReportStats, unknown>>;
  return {
    total: toSafeNumber(raw.total),
    pending: toSafeNumber(raw.pending),
    in_progress: toSafeNumber(raw.in_progress),
    resolved: toSafeNumber(raw.resolved),
    rejected: toSafeNumber(raw.rejected),
  };
}

async function fetchCountMap(
  rpc: "get_category_report_counts" | "get_location_report_counts",
  key: "category_id" | "location_id"
): Promise<Record<number, number>> {
  const { data, error } = await supabase.rpc(rpc);
  if (error) throw toStatsError(error);

  const counts: Record<number, number> = {};
  for (const row of ((data ?? []) as CountRow[])) {
    const id = row[key];
    if (id == null) continue;
    counts[Number(id)] = toSafeNumber(row.report_count);
  }
  return counts;
}

async function fetchCountsWithCache(
  kind: ReportCountKind,
  rpc: "get_category_report_counts" | "get_location_report_counts",
  key: "category_id" | "location_id",
  userId?: string | null
): Promise<Record<number, number>> {
  if (userId && !isOnlineSnapshot()) {
    const cached = await loadReportCountsCache(userId, kind);
    if (cached) return cached;
    throw new Error(
      "Tidak ada koneksi internet dan jumlah laporan belum tersimpan di perangkat."
    );
  }

  try {
    const counts = await fetchCountMap(rpc, key);
    if (userId) void saveReportCountsCache(userId, kind, counts);
    return counts;
  } catch (error) {
    if (userId && isNetworkError(error)) {
      const cached = await loadReportCountsCache(userId, kind);
      if (cached) return cached;
    }
    throw error;
  }
}

export async function fetchCategoryReportCounts(
  userId?: string | null
): Promise<Record<number, number>> {
  return fetchCountsWithCache(
    "category",
    "get_category_report_counts",
    "category_id",
    userId
  );
}

export async function fetchLocationReportCounts(
  userId?: string | null
): Promise<Record<number, number>> {
  return fetchCountsWithCache(
    "location",
    "get_location_report_counts",
    "location_id",
    userId
  );
}
