// =============================================
// REPORT CONTEXT & HOOKS — Global State Management + Supabase Cloud Sync
// Menerapkan STATE (useState), CUSTOM HOOK (useReports), & Optimistic UI (Modul 4)
//
// Catatan skala: context TIDAK menyimpan seluruh laporan.
// Daftar laporan diambil per halaman lewat hooks/usePaginatedReports.
// Context menyimpan cache detail laporan, statistik agregat, antrean offline,
// dan aksi mutasi.
// =============================================

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from "react";
import { AppState } from "react-native";
import { User } from "@supabase/supabase-js";
import { Report, ReportStatus, UserRole } from "../types";
import { useAuth } from "./AuthContext";
import { useNetwork } from "./NetworkContext";
import {
  CreateReportInput,
  deleteReportFromSupabase,
  fetchReportById,
  insertReportToSupabase,
  updateReportStatusInSupabase,
} from "../functions/supabaseReports";
import { fetchReportStats, ReportStats } from "../functions/reportStats";
import {
  getErrorMessage,
  isNetworkError,
  isOnlineSnapshot,
  OFFLINE_CACHE_MISS_MESSAGE,
  OFFLINE_MESSAGE,
} from "../lib/network";
import {
  findReportInPageCaches,
  loadDetailCache,
  loadPendingQueue,
  loadStatsCache,
  PendingReport,
  removeDetailCache,
  saveDetailCache,
  savePendingQueue,
  saveStatsCache,
} from "../lib/offlineStorage";
import {
  createPendingReport,
  generateUuid,
  pendingToReport,
  removePendingFiles,
} from "../lib/offlineQueue";
import {
  notifyTechniciansNewReport,
  sendLocalReportSubmittedNotification,
} from "../lib/notificationService";

interface ActionResult {
  success: boolean;
  error?: string;
  report?: Report;
  /** true bila laporan disimpan di antrean offline dan belum terkirim */
  queued?: boolean;
}

interface LoadReportOptions {
  force?: boolean;
}

interface ReportContextType {
  stats: ReportStats | null;
  isLoadingStats: boolean;
  statsError: string | null;
  refreshStats: () => Promise<void>;
  /** Dipakai listener notifikasi: segarkan statistik & tandai daftar perlu reload */
  refreshReports: () => Promise<void>;
  /** Bertambah setiap ada tambah/ubah/hapus laporan */
  dataVersion: number;
  addReport: (data: CreateReportInput) => Promise<ActionResult>;
  updateReportStatus: (id: string, status: ReportStatus) => Promise<ActionResult>;
  deleteReport: (id: string) => Promise<ActionResult>;
  findReportById: (id: string) => Report | undefined;
  loadReportById: (
    id: string,
    options?: LoadReportOptions
  ) => Promise<Report | null>;
  /** Laporan lokal yang menunggu sinkronisasi / gagal dikirim */
  pendingReports: Report[];
  pendingQueue: PendingReport[];
  pendingCount: number;
  isSyncingPending: boolean;
  syncPendingReports: () => Promise<void>;
  retryPendingReport: (localId: string) => Promise<ActionResult>;
  findPendingReport: (localId: string) => PendingReport | undefined;
}

const ReportContext = createContext<ReportContextType | undefined>(undefined);

const VALID_ROLES: UserRole[] = ["mahasiswa", "dosen", "admin", "teknisi"];

function getSafeRole(rawRole: unknown): UserRole {
  if (typeof rawRole === "string" && VALID_ROLES.includes(rawRole as UserRole)) {
    return rawRole as UserRole;
  }
  return "mahasiswa";
}

function buildOptimisticReport(
  user: User,
  data: CreateReportInput,
  tempId: string,
  nowIso: string
): Report {
  return {
    id: tempId,
    title: data.title.trim(),
    description: data.description.trim(),
    photoUrl: data.photoUri ?? null,
    completionPhotoUrl: null,
    gps: data.gps ?? null,
    attachment: data.attachment ?? null,
    status: "pending",
    priority: data.priority ?? "sedang",
    createdAt: nowIso,
    updatedAt: nowIso,
    category: {
      id: data.category.id,
      name: data.category.name,
      description: data.category.description ?? null,
    },
    location: {
      id: data.location.id,
      name: data.location.name,
      description: data.location.description ?? null,
    },
    reporter: {
      id: user.id,
      name:
        (user.user_metadata?.full_name as string | undefined) ||
        user.email?.split("@")[0] ||
        "Civitas Akademika",
      nimNidn: (user.user_metadata?.nim_nidn as string | undefined) || "-",
      email: user.email ?? "",
      pic: "",
      role: getSafeRole(user.user_metadata?.role),
      createdAt: nowIso,
    },
    technician: null,
    notes: null,
  };
}

export const ReportProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { isOnline } = useNetwork();

  const userIdRef = useRef<string | null>(userId);
  const userRef = useRef<User | null>(user);
  userIdRef.current = userId;
  userRef.current = user;

  // Cache hanya berisi laporan detail lengkap (hasil fetch by id / insert / update)
  const cacheRef = useRef<Record<string, Report>>({});
  const [, setCacheVersion] = useState(0);

  const queueRef = useRef<PendingReport[]>([]);
  const isSyncingRef = useRef(false);
  // Promise sinkron yang sedang berjalan, agar pemanggil lain bisa menunggu
  const syncPromiseRef = useRef<Promise<void> | null>(null);

  const [pendingQueue, setPendingQueue] = useState<PendingReport[]>([]);
  const [isSyncingPending, setIsSyncingPending] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);
  const [stats, setStats] = useState<ReportStats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);

  const writeCache = useCallback(
    (updater: (prev: Record<string, Report>) => Record<string, Report>) => {
      cacheRef.current = updater(cacheRef.current);
      setCacheVersion((version) => version + 1);
    },
    []
  );

  const refreshStats = useCallback(async () => {
    if (!userId) {
      setStats(null);
      setStatsError(null);
      setIsLoadingStats(false);
      return;
    }

    // Offline: langsung pakai statistik tersimpan tanpa menunggu timeout jaringan
    if (!isOnlineSnapshot()) {
      const cachedStats = await loadStatsCache(userId);
      if (userIdRef.current !== userId) return;
      if (cachedStats) {
        setStats(cachedStats);
        setStatsError(null);
      } else {
        setStatsError(OFFLINE_CACHE_MISS_MESSAGE);
      }
      setIsLoadingStats(false);
      return;
    }

    setIsLoadingStats(true);
    setStatsError(null);
    try {
      const nextStats = await fetchReportStats();
      if (userIdRef.current !== userId) return;
      setStats(nextStats);
      void saveStatsCache(userId, nextStats);
    } catch (error) {
      if (userIdRef.current !== userId) return;
      if (isNetworkError(error)) {
        const cachedStats = await loadStatsCache(userId);
        if (userIdRef.current !== userId) return;
        if (cachedStats) {
          setStats(cachedStats);
          setStatsError(null);
          return;
        }
      }
      setStatsError(getErrorMessage(error, "Gagal memuat statistik laporan."));
    } finally {
      if (userIdRef.current === userId) {
        setIsLoadingStats(false);
      }
    }
  }, [userId]);

  const refreshReports = useCallback(async () => {
    setDataVersion((version) => version + 1);
    await refreshStats();
  }, [refreshStats]);

  // Sinkronkan ulang ketika akun aktif berubah (mencegah kebocoran cache antar-user)
  useEffect(() => {
    let isActive = true;
    cacheRef.current = {};
    queueRef.current = [];
    setCacheVersion((version) => version + 1);
    setPendingQueue([]);
    setDataVersion(0);
    setStats(null);
    setStatsError(null);

    if (!userId) {
      setIsLoadingStats(false);
      return;
    }

    (async () => {
      const [cachedStats, cachedQueue] = await Promise.all([
        loadStatsCache(userId),
        loadPendingQueue(userId),
      ]);
      if (!isActive || userIdRef.current !== userId) return;

      if (cachedStats) {
        setStats((prev) => prev ?? cachedStats);
      }
      if (cachedQueue.length > 0) {
        queueRef.current = cachedQueue;
        setPendingQueue(cachedQueue);
        const currentUser = userRef.current;
        if (currentUser) {
          const nextCache = { ...cacheRef.current };
          for (const item of cachedQueue) {
            nextCache[item.localId] = pendingToReport(item, currentUser);
          }
          cacheRef.current = nextCache;
          setCacheVersion((version) => version + 1);
        }
      }
    })();

    refreshStats();
    return () => {
      isActive = false;
    };
  }, [userId, refreshStats]);

  // Saat koneksi kembali online: muat ulang data dari server
  const wasOnlineRef = useRef(isOnline);
  useEffect(() => {
    const wasOnline = wasOnlineRef.current;
    wasOnlineRef.current = isOnline;
    if (isOnline && !wasOnline && userId) {
      void refreshStats();
      setDataVersion((version) => version + 1);
    }
  }, [isOnline, userId, refreshStats]);

  // Sinkronkan antrean laporan offline (berurutan, satu per satu)
  const syncPendingReports = useCallback((): Promise<void> => {
    if (syncPromiseRef.current) return syncPromiseRef.current;

    const currentUser = userRef.current;
    const uid = currentUser?.id;
    const currentUserId = userIdRef.current;
    if (!uid || !currentUser || uid !== currentUserId) {
      return Promise.resolve();
    }
    if (isSyncingRef.current) return Promise.resolve();
    if (!isOnlineSnapshot()) return Promise.resolve();
    if (!queueRef.current.some((item) => item.status === "pending")) {
      return Promise.resolve();
    }

    isSyncingRef.current = true;
    setIsSyncingPending(true);

    const run = (async () => {
      let syncedCount = 0;
      try {
        const itemsToSync = queueRef.current.filter(
          (item) => item.status === "pending"
        );

        for (const queuedItem of itemsToSync) {
          if (!isOnlineSnapshot()) break;
          if (userIdRef.current !== uid) break;

          const current = queueRef.current.find(
            (item) => item.localId === queuedItem.localId
          );
          if (!current || current.status !== "pending") continue;

          try {
            const saved = await insertReportToSupabase(
              {
                title: current.payload.title,
                description: current.payload.description,
                category: current.payload.category,
                location: current.payload.location,
                priority: current.payload.priority,
                gps: current.payload.gps,
                photoUri: current.payload.photoUri,
                attachment: current.payload.attachment,
                clientId: current.clientId,
              },
              currentUser
            );

            // Jangan menulis ke cache akun baru jika akun berganti saat sinkron
            if (userIdRef.current !== uid) break;

            const remaining = queueRef.current.filter(
              (item) => item.localId !== current.localId
            );
            queueRef.current = remaining;
            setPendingQueue(remaining);
            await savePendingQueue(uid, remaining);
            await removePendingFiles(current);

            writeCache((prev) => {
              const next = { ...prev };
              delete next[current.localId];
              next[saved.id] = saved;
              // Alias agar layar detail yang masih membuka ID sementara tetap tampil
              next[current.localId] = saved;
              return next;
            });
            void saveDetailCache(uid, saved);
            setDataVersion((version) => version + 1);
            syncedCount += 1;

            void sendLocalReportSubmittedNotification(saved.id, saved.title);
            void notifyTechniciansNewReport({
              reportId: saved.id,
              title: saved.title,
              locationName: saved.location?.name,
              reporterName: saved.reporter?.name,
            });
          } catch (error) {
            if (isNetworkError(error)) {
              // Tetap di antrean; coba lagi saat koneksi kembali / app aktif
              break;
            }
            const message = getErrorMessage(error, "Gagal mengirim laporan.");
            const updated = queueRef.current.map((item) =>
              item.localId === current.localId
                ? {
                    ...item,
                    status: "failed" as const,
                    error: message,
                    attempts: item.attempts + 1,
                  }
                : item
            );
            queueRef.current = updated;
            setPendingQueue(updated);
            await savePendingQueue(uid, updated);
          }
        }

        if (syncedCount > 0) {
          void refreshStats();
        }
      } finally {
        isSyncingRef.current = false;
        setIsSyncingPending(false);
      }
    })();

    syncPromiseRef.current = run;
    void run.finally(() => {
      if (syncPromiseRef.current === run) {
        syncPromiseRef.current = null;
      }
    });
    return run;
  }, [refreshStats, writeCache]);

  // Picu sinkron otomatis saat antrean dimuat / koneksi kembali online
  useEffect(() => {
    if (!userId || !isOnline) return;
    if (!pendingQueue.some((item) => item.status === "pending")) return;
    void syncPendingReports();
  }, [userId, isOnline, pendingQueue, syncPendingReports]);

  // Sinkron saat aplikasi kembali aktif dari background
  useEffect(() => {
    if (!userId) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && isOnlineSnapshot()) {
        void syncPendingReports();
      }
    });
    return () => {
      subscription.remove();
    };
  }, [userId, syncPendingReports]);

  const findReportById = useCallback((id: string) => {
    return cacheRef.current[id];
  }, []);

  const findPendingReport = useCallback(
    (localId: string) => pendingQueue.find((item) => item.localId === localId),
    [pendingQueue]
  );

  const loadReportById = useCallback(
    async (id: string, options?: LoadReportOptions): Promise<Report | null> => {
      if (!id) return null;

      let cached = cacheRef.current[id];
      if (!cached && userId) {
        const persisted = await loadDetailCache(userId, id);
        if (persisted) {
          writeCache((prev) => ({ ...prev, [persisted.id]: persisted }));
          cached = persisted;
        }
      }

      // Draft offline hanya ada di cache lokal
      if (id.startsWith("temp-")) return cached ?? null;
      if (cached && !options?.force) return cached;

      const fallbackOffline = async (): Promise<Report> => {
        if (cached) return cached;
        if (userId) {
          const fromList = await findReportInPageCaches(userId, id);
          if (fromList) {
            writeCache((prev) => ({ ...prev, [fromList.id]: fromList }));
            return fromList;
          }
        }
        throw new Error("Laporan ini belum tersimpan untuk akses offline.");
      };

      if (!isOnlineSnapshot()) {
        return fallbackOffline();
      }

      try {
        const fetched = await fetchReportById(id);
        if (userIdRef.current !== userId) return null;

        if (fetched) {
          writeCache((prev) => ({ ...prev, [fetched.id]: fetched }));
          if (userId) void saveDetailCache(userId, fetched);
        } else {
          if (cached) {
            writeCache((prev) => {
              const next = { ...prev };
              delete next[id];
              return next;
            });
          }
          if (userId) void removeDetailCache(userId, id);
        }
        return fetched;
      } catch (error) {
        if (isNetworkError(error)) {
          return fallbackOffline();
        }
        throw new Error(
          getErrorMessage(error, "Gagal memuat detail laporan.")
        );
      }
    },
    [userId, writeCache]
  );

  const queueReportOffline = async (
    data: CreateReportInput,
    tempId: string,
    clientId: string
  ): Promise<ActionResult> => {
    if (!user) {
      return { success: false, error: "Sesi pengguna tidak ditemukan." };
    }

    try {
      const pending = await createPendingReport({
        user,
        input: { ...data, clientId },
        localId: tempId,
        clientId,
      });

      const nextQueue = [...queueRef.current, pending];
      queueRef.current = nextQueue;
      setPendingQueue(nextQueue);
      await savePendingQueue(user.id, nextQueue);

      const optimistic = pendingToReport(pending, user);
      writeCache((prev) => ({ ...prev, [tempId]: optimistic }));
      setDataVersion((version) => version + 1);
      return { success: true, report: optimistic, queued: true };
    } catch (error) {
      return {
        success: false,
        error: getErrorMessage(error, "Gagal menyimpan laporan untuk dikirim nanti."),
      };
    }
  };

  const addReport = async (data: CreateReportInput): Promise<ActionResult> => {
    if (!user) {
      return { success: false, error: "Sesi pengguna tidak ditemukan." };
    }

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const clientId = generateUuid();

    // Tanpa koneksi: langsung masukkan antrean offline
    if (!isOnlineSnapshot()) {
      return queueReportOffline(data, tempId, clientId);
    }

    // Optimistic UI: simpan sementara di cache sebelum request selesai
    const optimisticReport = buildOptimisticReport(user, data, tempId, nowIso);
    writeCache((prev) => ({ ...prev, [tempId]: optimisticReport }));

    try {
      const savedReport = await insertReportToSupabase(
        { ...data, clientId },
        user
      );
      writeCache((prev) => {
        const next = { ...prev };
        delete next[tempId];
        next[savedReport.id] = savedReport;
        return next;
      });
      if (userIdRef.current === user.id) {
        void saveDetailCache(user.id, savedReport);
      }
      setDataVersion((version) => version + 1);
      void refreshStats();
      return { success: true, report: savedReport };
    } catch (error) {
      // Rollback optimistic
      writeCache((prev) => {
        const next = { ...prev };
        delete next[tempId];
        return next;
      });

      if (isNetworkError(error)) {
        // Gagal karena jaringan: simpan ke antrean agar dikirim otomatis nanti
        return queueReportOffline(data, tempId, clientId);
      }

      return {
        success: false,
        error: getErrorMessage(error, "Gagal mengirim laporan ke server."),
      };
    }
  };

  const updateReportStatus = async (
    id: string,
    status: ReportStatus
  ): Promise<ActionResult> => {
    if (id.startsWith("temp-")) {
      return {
        success: false,
        error:
          "Laporan masih menunggu sinkronisasi. Ubah status setelah laporan terkirim.",
      };
    }
    if (!isOnlineSnapshot()) {
      return {
        success: false,
        error: "Butuh koneksi internet untuk mengubah status laporan.",
      };
    }

    const previous = cacheRef.current[id];
    const optimisticUpdatedAt = new Date().toISOString();

    // Optimistic UI update
    if (previous) {
      writeCache((prev) => ({
        ...prev,
        [id]: { ...prev[id], status, updatedAt: optimisticUpdatedAt },
      }));
    }

    try {
      const updated = await updateReportStatusInSupabase(id, status);
      writeCache((prev) => ({ ...prev, [updated.id]: updated }));
      if (userIdRef.current === userId) {
        void saveDetailCache(userId!, updated);
      }
      setDataVersion((version) => version + 1);
      void refreshStats();
      return { success: true, report: updated };
    } catch (error) {
      // Rollback ke state sebelum update
      if (previous) {
        writeCache((prev) => ({ ...prev, [id]: previous }));
      }
      return {
        success: false,
        error: getErrorMessage(error, "Gagal memperbarui status laporan."),
      };
    }
  };

  const deleteReport = async (id: string): Promise<ActionResult> => {
    // Draft lokal (belum pernah terkirim): hapus dari antrean & file salinan
    if (id.startsWith("temp-")) {
      const target = queueRef.current.find((item) => item.localId === id);
      if (!target) {
        return { success: false, error: "Draft laporan tidak ditemukan." };
      }
      const remaining = queueRef.current.filter((item) => item.localId !== id);
      queueRef.current = remaining;
      setPendingQueue(remaining);
      if (userId) await savePendingQueue(userId, remaining);
      await removePendingFiles(target);
      writeCache((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setDataVersion((version) => version + 1);
      return { success: true };
    }

    if (!isOnlineSnapshot()) {
      return {
        success: false,
        error: "Butuh koneksi internet untuk menghapus laporan.",
      };
    }

    const previous = cacheRef.current[id];

    // Optimistic UI delete
    writeCache((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });

    try {
      await deleteReportFromSupabase(id);
      if (userId) void removeDetailCache(userId, id);
      setDataVersion((version) => version + 1);
      void refreshStats();
      return { success: true };
    } catch (error) {
      // Rollback jika penghapusan gagal
      if (previous) {
        writeCache((prev) => ({ ...prev, [id]: previous }));
      }
      return {
        success: false,
        error: getErrorMessage(error, "Gagal menghapus laporan dari server."),
      };
    }
  };

  const retryPendingReport = async (localId: string): Promise<ActionResult> => {
    if (!userId) {
      return { success: false, error: "Sesi pengguna tidak ditemukan." };
    }
    if (!isOnlineSnapshot()) {
      return { success: false, error: OFFLINE_MESSAGE };
    }
    const target = queueRef.current.find((item) => item.localId === localId);
    if (!target) {
      return { success: false, error: "Draft laporan tidak ditemukan." };
    }

    const updated = queueRef.current.map((item) =>
      item.localId === localId
        ? { ...item, status: "pending" as const, error: null }
        : item
    );
    queueRef.current = updated;
    setPendingQueue(updated);
    await savePendingQueue(userId, updated);

    await syncPendingReports();

    const after = queueRef.current.find((item) => item.localId === localId);
    if (!after) {
      return { success: true };
    }
    if (after.status === "failed") {
      return {
        success: false,
        error: after.error || "Gagal mengirim ulang laporan.",
      };
    }
    return {
      success: false,
      error: "Laporan masih menunggu koneksi internet untuk dikirim.",
    };
  };

  const pendingReports = useMemo<Report[]>(() => {
    if (!user) return [];
    return pendingQueue.map((item) => pendingToReport(item, user));
  }, [pendingQueue, user]);

  return (
    <ReportContext.Provider
      value={{
        stats,
        isLoadingStats,
        statsError,
        refreshStats,
        refreshReports,
        dataVersion,
        addReport,
        updateReportStatus,
        deleteReport,
        findReportById,
        loadReportById,
        pendingReports,
        pendingQueue,
        pendingCount: pendingQueue.length,
        isSyncingPending,
        syncPendingReports,
        retryPendingReport,
        findPendingReport,
      }}
    >
      {children}
    </ReportContext.Provider>
  );
};

export const useReports = () => {
  const context = useContext(ReportContext);
  if (!context) {
    throw new Error("useReports must be used within a ReportProvider");
  }
  return context;
};
