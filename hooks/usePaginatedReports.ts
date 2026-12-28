// =============================================
// HOOK PAGINASI LAPORAN — Ambil laporan per halaman
// Mendukung filter server, pull-to-refresh, load more, auto-refresh,
// dan cache halaman pertama per kombinasi filter untuk mode offline.
// =============================================

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Report, ReportStatus } from "../types";
import { useAuth } from "../context/AuthContext";
import { useReports } from "../context/ReportContext";
import { useNetwork } from "../context/NetworkContext";
import { fetchReportsPage, ReportCursor } from "../functions/supabaseReports";
import {
  buildReportListCacheKey,
  loadReportPageCache,
  saveReportPageCache,
} from "../lib/offlineStorage";
import {
  getErrorMessage,
  isNetworkError,
  OFFLINE_CACHE_MISS_MESSAGE,
} from "../lib/network";

export interface PaginatedReportFilter {
  statuses?: ReportStatus[] | null;
  categoryId?: number | null;
  locationId?: number | null;
}

interface UsePaginatedReportsOptions {
  filter?: PaginatedReportFilter;
  pageSize?: number;
  enabled?: boolean;
}

interface UsePaginatedReportsResult {
  reports: Report[];
  total: number | null;
  isLoading: boolean;
  isRefreshing: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  /** true bila daftar yang tampil berasal dari cache lokal */
  fromCache: boolean;
  /** Pesan informasi saat data berasal dari cache / aksi butuh internet */
  offlineNotice: string | null;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
}

export function usePaginatedReports({
  filter,
  pageSize = 25,
  enabled = true,
}: UsePaginatedReportsOptions = {}): UsePaginatedReportsResult {
  const { user } = useAuth();
  const { dataVersion } = useReports();
  const { isOnline, isReady } = useNetwork();

  const [reports, setReports] = useState<Report[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(enabled && Boolean(user));
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);

  const cursorRef = useRef<ReportCursor | null>(null);
  const requestIdRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const reportsRef = useRef<Report[]>(reports);
  reportsRef.current = reports;
  // Menandai query (akun + filter) yang datanya sedang tampil
  const queryRef = useRef<{ userId: string | null; cacheKey: string } | null>(
    null
  );

  const statusesKey = (filter?.statuses ?? []).join(",");
  const categoryId = filter?.categoryId ?? null;
  const locationId = filter?.locationId ?? null;
  const active = enabled && Boolean(user);
  const userId = user?.id ?? null;

  const cacheKey = useMemo(
    () =>
      buildReportListCacheKey({
        pageSize,
        statuses: statusesKey ? statusesKey.split(",") : null,
        categoryId,
        locationId,
      }),
    [pageSize, statusesKey, categoryId, locationId]
  );

  const loadFirstPage = useCallback(
    async (mode: "initial" | "refresh") => {
      const requestId = ++requestIdRef.current;
      loadingMoreRef.current = false;
      setIsLoadingMore(false);

      if (!active) {
        queryRef.current = null;
        cursorRef.current = null;
        setReports([]);
        setTotal(null);
        setHasMore(false);
        setError(null);
        setFromCache(false);
        setOfflineNotice(null);
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      // Tunggu status jaringan awal selesai diperiksa agar cold-start online
      // tidak sempat menampilkan pesan offline.
      if (!isReady) {
        if (mode === "initial") setIsLoading(true);
        else setIsRefreshing(false);
        return;
      }

      const sameQuery =
        queryRef.current?.userId === userId &&
        queryRef.current?.cacheKey === cacheKey;
      const hasExistingData = sameQuery && reportsRef.current.length > 0;

      if (mode === "refresh") {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
        if (!hasExistingData) {
          setReports([]);
          setTotal(null);
          setHasMore(false);
          cursorRef.current = null;
        }
      }
      setError(null);
      setOfflineNotice(null);

      const statuses = statusesKey
        ? (statusesKey.split(",") as ReportStatus[])
        : null;

      const applyCacheFallback = async (fallbackError: string | null) => {
        // Data yang sudah tampil (mis. pull-to-refresh offline atau koneksi
        // putus saat scroll) tidak boleh hilang / terpotong ke halaman pertama.
        if (hasExistingData) {
          setHasMore(false);
          cursorRef.current = null;
          setFromCache(true);
          setError(null);
          setOfflineNotice(
            mode === "refresh"
              ? "Tidak ada koneksi internet. Data yang sudah dimuat tetap ditampilkan."
              : "Menampilkan data tersimpan. Data terbaru & halaman berikutnya membutuhkan koneksi internet."
          );
          return;
        }

        const cached = userId
          ? await loadReportPageCache(userId, cacheKey)
          : null;
        if (requestId !== requestIdRef.current) return;

        if (cached) {
          queryRef.current = { userId, cacheKey };
          setReports(cached.reports);
          setTotal(cached.total);
          setHasMore(false);
          cursorRef.current = null;
          setFromCache(true);
          setError(null);
          setOfflineNotice(
            "Menampilkan data tersimpan. Data terbaru & halaman berikutnya membutuhkan koneksi internet."
          );
          return;
        }

        queryRef.current = { userId, cacheKey };
        setFromCache(false);
        setOfflineNotice(null);
        setError(fallbackError ?? OFFLINE_CACHE_MISS_MESSAGE);
      };

      // Offline: langsung pakai cache tanpa menunggu request gagal
      if (!isOnline) {
        await applyCacheFallback(
          mode === "initial" ? OFFLINE_CACHE_MISS_MESSAGE : null
        );
        if (requestId === requestIdRef.current) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
        return;
      }

      try {
        const page = await fetchReportsPage({
          limit: pageSize,
          statuses,
          categoryId,
          locationId,
          includeCount: true,
        });
        if (requestId !== requestIdRef.current) return;

        queryRef.current = { userId, cacheKey };
        setReports(page.reports);
        setTotal(page.total);
        setHasMore(page.hasMore);
        cursorRef.current = page.nextCursor;
        setFromCache(false);
        setOfflineNotice(null);
        setError(null);

        if (userId) {
          void saveReportPageCache(userId, cacheKey, {
            reports: page.reports,
            total: page.total,
            hasMore: page.hasMore,
            nextCursor: page.nextCursor,
          });
        }
      } catch (err) {
        if (requestId !== requestIdRef.current) return;
        if (isNetworkError(err) || !isOnline) {
          await applyCacheFallback(
            getErrorMessage(err, "Gagal memuat laporan.")
          );
        } else {
          setError(getErrorMessage(err, "Gagal memuat laporan."));
        }
      } finally {
        if (requestId === requestIdRef.current) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [
      active,
      userId,
      isOnline,
      isReady,
      pageSize,
      statusesKey,
      categoryId,
      locationId,
      cacheKey,
    ]
  );

  // Muat halaman pertama saat filter / sesi / ukuran halaman / koneksi berubah
  useEffect(() => {
    loadFirstPage("initial");
  }, [loadFirstPage]);

  // Muat ulang setelah ada mutasi laporan (tambah/ubah status/hapus)
  const lastDataVersionRef = useRef(dataVersion);
  useEffect(() => {
    if (lastDataVersionRef.current === dataVersion) return;
    lastDataVersionRef.current = dataVersion;
    loadFirstPage("refresh");
  }, [dataVersion, loadFirstPage]);

  const refresh = useCallback(async () => {
    await loadFirstPage("refresh");
  }, [loadFirstPage]);

  const loadMore = useCallback(async () => {
    if (
      !active ||
      isLoading ||
      isRefreshing ||
      isLoadingMore ||
      loadingMoreRef.current ||
      !hasMore ||
      !cursorRef.current
    ) {
      return;
    }

    if (!isOnline) {
      setOfflineNotice(
        "Muat laporan berikutnya membutuhkan koneksi internet."
      );
      return;
    }

    const cursor = cursorRef.current;
    const requestId = requestIdRef.current;
    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    setError(null);

    try {
      const statuses = statusesKey
        ? (statusesKey.split(",") as ReportStatus[])
        : null;
      const page = await fetchReportsPage({
        cursor,
        limit: pageSize,
        statuses,
        categoryId,
        locationId,
        includeCount: false,
      });
      if (requestId !== requestIdRef.current) return;

      setReports((prev) => {
        const existingIds = new Set(prev.map((item) => item.id));
        const fresh = page.reports.filter((item) => !existingIds.has(item.id));
        return fresh.length > 0 ? [...prev, ...fresh] : prev;
      });
      setHasMore(page.hasMore);
      cursorRef.current = page.nextCursor;
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      if (isNetworkError(err) || !isOnline) {
        setOfflineNotice(
          "Tidak ada koneksi internet. Data yang sudah dimuat tetap ditampilkan."
        );
      } else {
        setError(
          getErrorMessage(err, "Gagal memuat laporan berikutnya.")
        );
      }
    } finally {
      if (requestId === requestIdRef.current) {
        loadingMoreRef.current = false;
        setIsLoadingMore(false);
      }
    }
  }, [
    active,
    isOnline,
    isLoading,
    isRefreshing,
    isLoadingMore,
    hasMore,
    statusesKey,
    categoryId,
    locationId,
    pageSize,
  ]);

  return {
    reports,
    total,
    isLoading,
    isRefreshing,
    isLoadingMore,
    hasMore,
    error,
    fromCache,
    offlineNotice,
    refresh,
    loadMore,
  };
}
