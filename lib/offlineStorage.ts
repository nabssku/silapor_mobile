// =============================================
// OFFLINE STORAGE — Cache lokal per-user (AsyncStorage)
// Menyimpan profil, katalog, statistik, halaman pertama laporan,
// detail laporan terakhir, dan antrean laporan offline.
// =============================================

import AsyncStorage from "@react-native-async-storage/async-storage";
import type {
  Category,
  DeviceLocation,
  Location,
  Report,
  ReportAttachment,
  ReportPriority,
  ReportStatus,
  UserProfile,
} from "../types";
import type { ReportStats } from "../functions/reportStats";
import type { ReportCursor } from "../functions/supabaseReports";

const STORE_PREFIX = "silapor:v1";
const MAX_LIST_CACHES = 10;
const MAX_DETAIL_CACHES = 50;

export interface CatalogCache {
  categories: Category[];
  locations: Location[];
  savedAt: number;
}

export interface ReportPageCache {
  reports: Report[];
  total: number | null;
  hasMore: boolean;
  nextCursor: ReportCursor | null;
  savedAt: number;
}

export interface PendingReportPayload {
  title: string;
  description: string;
  category: Category;
  location: Location;
  priority: ReportPriority;
  gps: DeviceLocation | null;
  photoUri: string | null;
  attachment: ReportAttachment | null;
}

export interface PendingReport {
  localId: string;
  /** UUID tetap agar retry tidak membuat laporan ganda di server */
  clientId: string;
  userId: string;
  createdAt: string;
  payload: PendingReportPayload;
  status: "pending" | "failed";
  error: string | null;
  attempts: number;
}

function keyFor(userId: string, name: string): string {
  return `${STORE_PREFIX}:${userId}:${name}`;
}

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (error) {
    console.warn("[SiLapor Offline] Gagal membaca cache:", key, error);
    return null;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn("[SiLapor Offline] Gagal menyimpan cache:", key, error);
  }
}

async function removeKey(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key);
  } catch (error) {
    console.warn("[SiLapor Offline] Gagal menghapus cache:", key, error);
  }
}

// ---------- Profil akun ----------

export async function loadProfileCache(
  userId: string
): Promise<UserProfile | null> {
  return readJson<UserProfile>(keyFor(userId, "profile"));
}

export async function saveProfileCache(
  userId: string,
  profile: UserProfile
): Promise<void> {
  await writeJson(keyFor(userId, "profile"), profile);
}

export async function removeProfileCache(userId: string): Promise<void> {
  await removeKey(keyFor(userId, "profile"));
}

// ---------- Katalog kategori & lokasi ----------

export async function loadCatalogCache(
  userId: string
): Promise<CatalogCache | null> {
  const cached = await readJson<CatalogCache>(keyFor(userId, "catalog"));
  if (!cached || !Array.isArray(cached.categories) || !Array.isArray(cached.locations)) {
    return null;
  }
  return cached;
}

export async function saveCatalogCache(
  userId: string,
  categories: Category[],
  locations: Location[]
): Promise<void> {
  await writeJson(keyFor(userId, "catalog"), {
    categories,
    locations,
    savedAt: Date.now(),
  } satisfies CatalogCache);
}

// ---------- Statistik laporan ----------

export async function loadStatsCache(
  userId: string
): Promise<ReportStats | null> {
  const cached = await readJson<Partial<ReportStats>>(keyFor(userId, "stats"));
  if (!cached) return null;
  const fields: (keyof ReportStats)[] = [
    "total",
    "pending",
    "in_progress",
    "resolved",
    "rejected",
  ];
  if (fields.some((field) => typeof cached[field] !== "number")) return null;
  return cached as ReportStats;
}

export async function saveStatsCache(
  userId: string,
  stats: ReportStats
): Promise<void> {
  await writeJson(keyFor(userId, "stats"), stats);
}

// ---------- Jumlah laporan per kategori/lokasi ----------

export type ReportCountKind = "category" | "location";

export async function loadReportCountsCache(
  userId: string,
  kind: ReportCountKind
): Promise<Record<number, number> | null> {
  const cached = await readJson<Record<string, number>>(
    keyFor(userId, `counts:${kind}`)
  );
  if (!cached || typeof cached !== "object") return null;
  const result: Record<number, number> = {};
  for (const [key, value] of Object.entries(cached)) {
    const id = Number(key);
    if (Number.isFinite(id) && typeof value === "number") {
      result[id] = value;
    }
  }
  return result;
}

export async function saveReportCountsCache(
  userId: string,
  kind: ReportCountKind,
  counts: Record<number, number>
): Promise<void> {
  await writeJson(keyFor(userId, `counts:${kind}`), counts);
}

// ---------- Halaman pertama daftar laporan ----------

export function buildReportListCacheKey(params: {
  pageSize: number;
  statuses: string[] | null;
  categoryId: number | null;
  locationId: number | null;
}): string {
  const statusKey = params.statuses?.length
    ? [...params.statuses].sort().join("+")
    : "all";
  return `list:p${params.pageSize}:s:${statusKey}:c:${
    params.categoryId ?? "all"
  }:l:${params.locationId ?? "all"}`;
}

export async function loadReportPageCache(
  userId: string,
  cacheKey: string
): Promise<ReportPageCache | null> {
  const cached = await readJson<ReportPageCache>(keyFor(userId, cacheKey));
  if (!cached || !Array.isArray(cached.reports)) return null;
  return cached;
}

export async function saveReportPageCache(
  userId: string,
  cacheKey: string,
  page: Omit<ReportPageCache, "savedAt">
): Promise<void> {
  const indexKey = keyFor(userId, "listIndex");
  const index = (await readJson<string[]>(indexKey)) ?? [];
  const nextIndex = [cacheKey, ...index.filter((key) => key !== cacheKey)];

  await writeJson(keyFor(userId, cacheKey), {
    ...page,
    savedAt: Date.now(),
  } satisfies ReportPageCache);

  // Batasi jumlah cache filter agar storage tidak membengkak
  const evicted = nextIndex.slice(MAX_LIST_CACHES);
  const kept = nextIndex.slice(0, MAX_LIST_CACHES);
  await writeJson(indexKey, kept);
  await Promise.all(evicted.map((key) => removeKey(keyFor(userId, key))));
}

/** Cari laporan dari cache kartu daftar (tanpa foto/GPS/attachment). */
export async function findReportInPageCaches(
  userId: string,
  reportId: string
): Promise<Report | null> {
  const index = (await readJson<string[]>(keyFor(userId, "listIndex"))) ?? [];
  for (const cacheKey of index) {
    const cached = await readJson<ReportPageCache>(keyFor(userId, cacheKey));
    const found = cached?.reports?.find((item) => item.id === reportId);
    if (found) return found;
  }
  return null;
}

// ---------- Detail laporan (cache terbatas) ----------

export async function loadDetailCache(
  userId: string,
  reportId: string
): Promise<Report | null> {
  return readJson<Report>(keyFor(userId, `detail:${reportId}`));
}

export async function saveDetailCache(
  userId: string,
  report: Report
): Promise<void> {
  const indexKey = keyFor(userId, "detailIndex");
  const index = (await readJson<string[]>(indexKey)) ?? [];
  const nextIndex = [report.id, ...index.filter((id) => id !== report.id)];

  await writeJson(keyFor(userId, `detail:${report.id}`), report);

  const evicted = nextIndex.slice(MAX_DETAIL_CACHES);
  const kept = nextIndex.slice(0, MAX_DETAIL_CACHES);
  await writeJson(indexKey, kept);
  await Promise.all(
    evicted.map((id) => removeKey(keyFor(userId, `detail:${id}`)))
  );
}

export async function removeDetailCache(
  userId: string,
  reportId: string
): Promise<void> {
  const index = (await readJson<string[]>(keyFor(userId, "detailIndex"))) ?? [];
  if (index.includes(reportId)) {
    await writeJson(
      keyFor(userId, "detailIndex"),
      index.filter((id) => id !== reportId)
    );
  }
  await removeKey(keyFor(userId, `detail:${reportId}`));
}

// ---------- Antrean laporan offline ----------

export async function loadPendingQueue(userId: string): Promise<PendingReport[]> {
  const cached = await readJson<PendingReport[]>(keyFor(userId, "pending"));
  if (!Array.isArray(cached)) return [];
  return cached.filter(
    (item) =>
      item &&
      typeof item.localId === "string" &&
      typeof item.clientId === "string" &&
      item.payload &&
      item.payload.category &&
      item.payload.location
  );
}

export async function savePendingQueue(
  userId: string,
  queue: PendingReport[]
): Promise<void> {
  await writeJson(keyFor(userId, "pending"), queue);
}

/**
 * Hapus semua cache & antrean milik akun saat logout / ganti akun
 * agar data tidak terbaca oleh akun lain di perangkat yang sama.
 */
export async function clearUserReadableCache(userId: string): Promise<void> {
  const listIndexKey = keyFor(userId, "listIndex");
  const detailIndexKey = keyFor(userId, "detailIndex");
  const [listIndex, detailIndex] = await Promise.all([
    readJson<string[]>(listIndexKey),
    readJson<string[]>(detailIndexKey),
  ]);

  const keys = new Set<string>([
    keyFor(userId, "profile"),
    keyFor(userId, "catalog"),
    keyFor(userId, "stats"),
    keyFor(userId, "counts:category"),
    keyFor(userId, "counts:location"),
    keyFor(userId, "pending"),
    listIndexKey,
    detailIndexKey,
  ]);
  for (const key of listIndex ?? []) keys.add(keyFor(userId, key));
  for (const id of detailIndex ?? []) keys.add(keyFor(userId, `detail:${id}`));

  await Promise.all(Array.from(keys).map(removeKey));
}

export type { ReportStatus };
