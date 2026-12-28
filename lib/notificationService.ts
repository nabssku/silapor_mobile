// =============================================
// NOTIFICATION SERVICE — Modul 6: Local, Scheduled & Remote Push Notifications
// =============================================

import { Platform } from "react-native";
import { isOnlineSnapshot } from "./network";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { supabase } from "./supabase";
import { ReportStatus } from "../types";

const EXPO_PUSH_ENDPOINT = "https://exp.host/--/api/v2/push/send";
const ANDROID_CHANNEL_ID = "default";

const isExpoGoAndroid =
  Platform.OS === "android" &&
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

let cachedPushToken: string | null = null;
let hasAttemptedAndroidChannel = false;

export type NotificationRouteData = {
  screen?: string;
  reportId?: string;
  type?:
    | "local_report_created"
    | "scheduled_reminder"
    | "new_report"
    | "status_updated";
  status?: ReportStatus;
};

interface ExpoPushMessage {
  to: string;
  title: string;
  body: string;
  sound?: "default";
  channelId?: string;
  data?: NotificationRouteData;
}

const STATUS_LABEL_MAP: Record<string, string> = {
  pending: "Menunggu / Dibuka Kembali",
  in_progress: "Sedang Diproses",
  resolved: "Selesai",
  rejected: "Ditolak",
};

// 1. Konfigurasi Foreground Handler di tingkat atas (agar banner & suara muncul saat app terbuka)
if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

// 2. Validasi perangkat fisik & konfigurasi Android Notification Channel
export async function setupDeviceAndChannel(): Promise<boolean> {
  if (Platform.OS === "web") {
    return false;
  }

  // Expo Go Android SDK 53+ bermasalah pada ExpoNotificationChannelManager -> lewati di Expo Go
  if (Platform.OS === "android" && !isExpoGoAndroid && !hasAttemptedAndroidChannel) {
    hasAttemptedAndroidChannel = true;
    try {
      await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
        name: "Notifikasi SiLapor",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#FF2563EB",
      });
    } catch (channelError) {
      console.warn(
        "[SiLapor Push] Channel kustom dilewati, memakai channel default:",
        channelError
      );
    }
  }

  if (!Device.isDevice) {
    console.warn(
      "[SiLapor Push] Perangkat fisik diperlukan untuk mendapatkan ExponentPushToken."
    );
    return false;
  }

  return true;
}

// 3. Meminta izin notifikasi (dipakai baik lokal maupun remote)
export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    console.warn("[SiLapor Push] Izin notifikasi ditolak oleh pengguna.");
    return false;
  }

  return true;
}

// 4. Mengambil ExponentPushToken & menyimpannya ke tabel user_push_tokens lewat RPC
export async function registerAndSyncPushToken(): Promise<string | null> {
  if (Platform.OS === "web") return null;

  // Remote push token tidak didukung Expo Go Android sejak SDK 53 (lokal tetap berjalan)
  if (isExpoGoAndroid) {
    console.log(
      "[SiLapor Push] Berjalan di Expo Go Android: sinkronisasi remote push token dilewati, notifikasi lokal tetap aktif."
    );
    return null;
  }

  try {
    const isPhysicalDevice = await setupDeviceAndChannel();
    const hasPermission = await ensureNotificationPermission();

    if (!isPhysicalDevice || !hasPermission) {
      return null;
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId;

    const pushTokenData = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );

    const token = pushTokenData.data;
    cachedPushToken = token;
    console.log("[SiLapor Push] ExponentPushToken:", token);

    const { error } = await supabase.rpc("register_push_token", {
      p_token: token,
      p_platform: Platform.OS,
    });

    if (error) {
      console.warn(
        "[SiLapor Push] Gagal sinkronisasi token ke Supabase:",
        error.message
      );
    }

    return token;
  } catch (error) {
    console.warn("[SiLapor Push] Gagal mengambil push token:", error);
    return null;
  }
}

// 5. Hapus token perangkat saat user logout agar notif akun lama tidak masuk lagi
export async function unregisterCurrentPushToken(): Promise<void> {
  if (Platform.OS === "web" || !cachedPushToken) return;

  // Saat offline jangan tunggu request jaringan; token lokal tetap dibuang
  if (!isOnlineSnapshot()) {
    cachedPushToken = null;
    return;
  }

  try {
    await supabase
      .from("user_push_tokens")
      .delete()
      .eq("expo_push_token", cachedPushToken);
  } catch (error) {
    console.warn("[SiLapor Push] Gagal menghapus token saat logout:", error);
  } finally {
    cachedPushToken = null;
  }
}

// 6. Notifikasi Lokal Instan (saat pelapor berhasil submit laporan -> tap menuju detail laporan)
export async function sendLocalReportSubmittedNotification(
  reportId: string,
  reportTitle: string
): Promise<string | null> {
  if (Platform.OS === "web") return null;

  try {
    await setupDeviceAndChannel();
    const hasPermission = await ensureNotificationPermission();
    if (!hasPermission) return null;

    const notifId = await Notifications.scheduleNotificationAsync({
      content: {
        title: "Laporan Berhasil Dikirim!",
        body: `"${reportTitle}" sudah masuk ke sistem. Ketuk untuk melihat detail laporan.`,
        sound: true,
        data: {
          screen: `/(app)/detail/${reportId}`,
          reportId,
          type: "local_report_created",
        } satisfies NotificationRouteData,
      },
      trigger: null,
    });

    console.log("[SiLapor Local Notif] Notif instan terkirim, ID:", notifId);
    return notifId;
  } catch (error) {
    console.warn("[SiLapor Local Notif] Gagal mengirim notif instan:", error);
    return null;
  }
}

// 7. Notifikasi Lokal Terjadwal (default 10 detik untuk demo cek status laporan)
export async function scheduleCheckStatusReminder(
  reportId: string,
  reportTitle: string,
  delaySeconds = 10
): Promise<string | null> {
  if (Platform.OS === "web") return null;

  try {
    await setupDeviceAndChannel();
    const hasPermission = await ensureNotificationPermission();
    if (!hasPermission) return null;

    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: "Pengingat Cek Status Laporan",
        body: `Yuk cek perkembangan perbaikan untuk "${reportTitle}".`,
        sound: true,
        data: {
          screen: `/(app)/detail/${reportId}`,
          reportId,
          type: "scheduled_reminder",
        } satisfies NotificationRouteData,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: delaySeconds,
        repeats: false,
      },
    });

    console.log(
      `[SiLapor Local Notif] Pengingat ${delaySeconds} detik dijadwalkan, ID:`,
      notificationId
    );
    return notificationId;
  } catch (error) {
    console.warn(
      "[SiLapor Local Notif] Gagal menjadwalkan pengingat:",
      error
    );
    return null;
  }
}

// 8. Membatalkan notifikasi terjadwal tertentu berdasarkan notificationId
export async function cancelScheduledReminder(
  notificationId: string
): Promise<void> {
  if (Platform.OS === "web" || !notificationId) return;
  await Notifications.cancelScheduledNotificationAsync(notificationId);
}

// 9. Pengiriman payload HTTP POST ke Expo Push Server
async function sendExpoPushMessages(messages: ExpoPushMessage[]): Promise<void> {
  const validMessages = messages.filter(
    (msg) =>
      msg.to.startsWith("ExponentPushToken[") ||
      msg.to.startsWith("ExpoPushToken[")
  );

  if (validMessages.length === 0) return;

  try {
    const response = await fetch(EXPO_PUSH_ENDPOINT, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-encoding": "gzip, deflate",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(validMessages),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.warn("[SiLapor Push] Expo Push API error:", errorText);
    }
  } catch (error) {
    console.warn("[SiLapor Push] Gagal menghubungi Expo Push Server:", error);
  }
}

// 10. Remote Push ke semua Teknisi saat ada laporan baru masuk
export async function notifyTechniciansNewReport(params: {
  reportId: string;
  title: string;
  locationName?: string;
  reporterName?: string;
}): Promise<void> {
  try {
    const { data, error } = await supabase
      .from("user_push_tokens")
      .select("expo_push_token")
      .eq("role", "teknisi");

    if (error || !data || data.length === 0) return;

    const uniqueTokens = Array.from(
      new Set(data.map((row) => row.expo_push_token as string).filter(Boolean))
    );

    const lokasiText = params.locationName ? ` di ${params.locationName}` : "";
    const pelaporText = params.reporterName ? ` oleh ${params.reporterName}` : "";

    const messages: ExpoPushMessage[] = uniqueTokens.map((token) => ({
      to: token,
      title: "Laporan Kerusakan Baru Masuk!",
      body: `${params.title}${lokasiText}${pelaporText}. Ketuk untuk menindaklanjuti.`,
      sound: "default",
      channelId: ANDROID_CHANNEL_ID,
      data: {
        screen: `/(app)/detail/${params.reportId}`,
        reportId: params.reportId,
        type: "new_report",
      },
    }));

    await sendExpoPushMessages(messages);
  } catch (error) {
    console.warn("[SiLapor Push] Gagal mengirim notif ke teknisi:", error);
  }
}

// 11. Remote Push ke Pelapor saat Teknisi mengubah status laporan
export async function notifyReporterStatusUpdated(params: {
  reportId: string;
  title: string;
  reporterId: string;
  status: ReportStatus;
}): Promise<void> {
  try {
    const { data, error } = await supabase
      .from("user_push_tokens")
      .select("expo_push_token")
      .eq("user_id", params.reporterId);

    if (error || !data || data.length === 0) return;

    const uniqueTokens = Array.from(
      new Set(data.map((row) => row.expo_push_token as string).filter(Boolean))
    );

    const statusLabel = STATUS_LABEL_MAP[params.status] ?? params.status;

    const messages: ExpoPushMessage[] = uniqueTokens.map((token) => ({
      to: token,
      title: "Status Laporan Diperbarui",
      body: `Laporan "${params.title}" kini berstatus: ${statusLabel}.`,
      sound: "default",
      channelId: ANDROID_CHANNEL_ID,
      data: {
        screen: `/(app)/detail/${params.reportId}`,
        reportId: params.reportId,
        type: "status_updated",
        status: params.status,
      },
    }));

    await sendExpoPushMessages(messages);
  } catch (error) {
    console.warn("[SiLapor Push] Gagal mengirim notif ke pelapor:", error);
  }
}