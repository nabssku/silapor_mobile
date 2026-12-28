// =============================================
// NETWORK HELPERS — Status koneksi global & deteksi error jaringan
// Dipakai oleh context, hook, dan service Supabase untuk fallback offline.
// =============================================

export const OFFLINE_MESSAGE =
  "Tidak ada koneksi internet. Periksa jaringan Anda lalu coba lagi.";

export const OFFLINE_CACHE_MISS_MESSAGE =
  "Tidak ada koneksi internet dan data ini belum tersimpan di perangkat.";

// Snapshot sinkron agar fungsi non-React bisa mengecek kondisi koneksi.
// Default false sampai NetInfo selesai memeriksa agar cold-start offline
// tidak menunggu request jaringan yang pasti gagal.
let onlineSnapshot = false;

export function setOnlineSnapshot(next: boolean): void {
  onlineSnapshot = next;
}

export function isOnlineSnapshot(): boolean {
  return onlineSnapshot;
}

function getRawMessage(error: unknown): string {
  if (!error) return "";
  if (typeof error === "string") return error;
  if (typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return "";
}

/** Deteksi error yang berasal dari koneksi bermasalah (bukan error validasi/server). */
export function isNetworkError(error: unknown): boolean {
  if (!error) return false;
  if (!onlineSnapshot) return true;
  if (typeof TypeError !== "undefined" && error instanceof TypeError) {
    return true;
  }

  const code =
    typeof error === "object" && error && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";
  if (
    ["NETWORK_ERROR", "ECONNABORTED", "ETIMEDOUT", "ERR_NETWORK"].includes(code)
  ) {
    return true;
  }

  const message = getRawMessage(error).toLowerCase();
  return /network request failed|failed to fetch|fetch failed|networkerror|load failed|internet connection|offline|timed out|timeout|connection refused|socket hang up|econn|tidak ada koneksi|butuh koneksi internet/.test(
    message
  );
}

/** Ubah error apa pun menjadi pesan yang ramah pengguna berbahasa Indonesia. */
export function getErrorMessage(error: unknown, fallback: string): string {
  if (isNetworkError(error)) return OFFLINE_MESSAGE;
  const raw = getRawMessage(error);
  if (raw) {
    // Supabase terkadang membungkus TypeError menjadi string "TypeError: ..."
    if (/network request failed|failed to fetch|fetch failed/i.test(raw)) {
      return OFFLINE_MESSAGE;
    }
    return raw;
  }
  return fallback;
}
