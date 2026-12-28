// =============================================
// HALAMAN DETAIL LAPORAN (Cloud Update Status & Delete + Modul 6 Notifications)
// =============================================

import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTheme } from "../../../context/ThemeContext";
import { useAuth } from "../../../context/AuthContext";
import { useReports } from "../../../context/ReportContext";

import {
  formatTanggal,
  getStatusLabel,
  getStatusColor,
  getPriorityColor,
  generateReportCode,
} from "../../../functions";
import { getShareableUri } from "../../../functions/reportPhotos";
import { formatFileSize } from "../../../components/device/DocumentAttachmentPicker";
import * as Clipboard from "expo-clipboard";
import * as Sharing from "expo-sharing";
import {
  errorFeedback,
  successFeedback,
  tapFeedback,
} from "../../../functions/haptics";
import {
  cancelScheduledReminder,
  notifyReporterStatusUpdated,
  scheduleCheckStatusReminder,
} from "../../../lib/notificationService";

export default function DetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme, styles } = useTheme();
  const { user, role } = useAuth();
  const {
    findReportById,
    isLoadingReports,
    refreshReports,
    updateReportStatus,
    deleteReport,
  } = useReports();

  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasRetriedFetch, setHasRetriedFetch] = useState(false);

  // Modul 6: State pengingat terjadwal (10 detik) & ID untuk pembatalan spesifik
  const [scheduledNotifId, setScheduledNotifId] = useState<string | null>(null);
  const [isSchedulingReminder, setIsSchedulingReminder] = useState(false);
  const reminderResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const report = id ? findReportById(id) : undefined;

  // Reset flag retry jika parameter id berubah (misal tap notifikasi laporan lain)
  useEffect(() => {
    setHasRetriedFetch(false);
  }, [id]);

  // Auto-sync 1x jika laporan belum ada di cache lokal (misal dari tap notif cold-start / laporan baru)
  useEffect(() => {
    if (!id || report || isLoadingReports || hasRetriedFetch) return;
    setHasRetriedFetch(true);
    refreshReports();
  }, [id, report, isLoadingReports, hasRetriedFetch, refreshReports]);

  // Bersihkan timer reset tombol pengingat saat keluar halaman
  useEffect(() => {
    return () => {
      if (reminderResetTimerRef.current) {
        clearTimeout(reminderResetTimerRef.current);
      }
    };
  }, []);

  if (!report && (isLoadingReports || (!hasRetriedFetch && Boolean(id)))) {
    return (
      <View
        style={[
          styles.container,
          { justifyContent: "center", alignItems: "center", gap: 12 },
        ]}
      >
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{ color: theme.textSecondary, fontSize: 14 }}>
          Memuat detail laporan...
        </Text>
      </View>
    );
  }

  if (!report) {
    return (
      <View
        style={[
          styles.container,
          { justifyContent: "center", alignItems: "center" },
        ]}
      >
        <Ionicons
          name="alert-circle-outline"
          size={64}
          color={theme.textSecondary}
        />
        <Text style={[styles.emptyText, { marginTop: 16 }]}>
          Laporan tidak ditemukan
        </Text>
        <Pressable
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/(app)" as any)
          }
          style={{ marginTop: 20 }}
        >
          <Text style={{ color: theme.primary, fontWeight: "600" }}>
            ← Kembali
          </Text>
        </Pressable>
      </View>
    );
  }

  const canManageStatus = role === "teknisi" || role === "admin";
  const isOwner = Boolean(user?.id && report.reporter?.id === user.id);

  const statusColor = getStatusColor(report.status);
  const priorityColor = getPriorityColor(report.priority);
  const isResolved = report.status === "resolved";
  const isTemp = report.id.startsWith("temp-");

  const handleToggleResolve = async () => {
    if (!canManageStatus || isUpdating || isDeleting || isTemp) return;
    setIsUpdating(true);
    const nextStatus = isResolved ? "pending" : "resolved";
    const result = await updateReportStatus(report.id, nextStatus);
    setIsUpdating(false);

    if (!result.success) {
      Alert.alert(
        "Gagal Memperbarui",
        result.error || "Tidak dapat memperbarui status laporan."
      );
      return;
    }

    successFeedback();

    // Modul 6: Kirim Remote Push Notification ke pelapor saat status diubah teknisi
    if (report.reporter?.id) {
      void notifyReporterStatusUpdated({
        reportId: report.id,
        title: report.title,
        reporterId: report.reporter.id,
        status: nextStatus,
      });
    }
  };

  const handleScheduleReminder = async () => {
    if (isSchedulingReminder || isTemp) return;
    if (Platform.OS === "web") {
      if (typeof window !== "undefined") {
        window.alert(
          "Pengingat notifikasi terjadwal hanya tersedia di perangkat Android/iOS."
        );
      }
      return;
    }

    setIsSchedulingReminder(true);
    const notifId = await scheduleCheckStatusReminder(
      report.id,
      report.title,
      10
    );
    setIsSchedulingReminder(false);

    if (!notifId) {
      errorFeedback();
      Alert.alert(
        "Gagal Menjadwalkan",
        "Pastikan izin notifikasi sudah diaktifkan di perangkat Anda."
      );
      return;
    }

    successFeedback();
    setScheduledNotifId(notifId);

    if (reminderResetTimerRef.current) {
      clearTimeout(reminderResetTimerRef.current);
    }
    reminderResetTimerRef.current = setTimeout(() => {
      setScheduledNotifId(null);
    }, 10500);

    Alert.alert(
      "Pengingat Dijadwalkan",
      "Notifikasi pengingat cek status laporan akan muncul dalam 10 detik."
    );
  };

  const handleCancelReminder = async () => {
    if (!scheduledNotifId) return;
    await cancelScheduledReminder(scheduledNotifId);
    if (reminderResetTimerRef.current) {
      clearTimeout(reminderResetTimerRef.current);
      reminderResetTimerRef.current = null;
    }
    setScheduledNotifId(null);
    tapFeedback();
    Alert.alert(
      "Pengingat Dibatalkan",
      "Notifikasi terjadwal untuk laporan ini berhasil dibatalkan."
    );
  };

  const executeDelete = async () => {
    if (!isOwner || isDeleting || isUpdating || isTemp) return;
    setIsDeleting(true);
    const result = await deleteReport(report.id);
    setIsDeleting(false);

    if (!result.success) {
      const errMsg = result.error || "Tidak dapat menghapus laporan.";
      if (Platform.OS === "web" && typeof window !== "undefined") {
        window.alert(errMsg);
      } else {
        Alert.alert("Gagal Menghapus", errMsg);
      }
      return;
    }

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(app)" as any);
    }
  };

  const reportCode = generateReportCode(report.id.slice(0, 8));

  // expo-clipboard: salin kode laporan ke clipboard HP
  const handleCopyCode = async () => {
    await Clipboard.setStringAsync(reportCode);
    successFeedback();
    Alert.alert("Disalin", `Kode ${reportCode} sudah disalin ke clipboard.`);
  };

  // expo-sharing: buka menu share bawaan HP (foto dari cloud diunduh dulu ke cache)
  const handleShareFile = async (uri: string, mimeType?: string | null) => {
    tapFeedback();
    if (!(await Sharing.isAvailableAsync())) {
      errorFeedback();
      Alert.alert(
        "Tidak Didukung",
        "Fitur berbagi tidak tersedia di perangkat ini."
      );
      return;
    }
    if (!uri.startsWith("file://") && !uri.startsWith("https://")) {
      errorFeedback();
      Alert.alert(
        "Tidak Bisa Dibagikan",
        "File tidak tersimpan di perangkat ini."
      );
      return;
    }
    try {
      await Sharing.shareAsync(await getShareableUri(uri), {
        mimeType: mimeType ?? undefined,
        dialogTitle: `Bagikan ${reportCode}`,
      });
    } catch {
      errorFeedback();
      Alert.alert("Gagal Membagikan", "File tidak dapat dibuka atau diunduh.");
    }
  };

  const handleDeletePress = () => {
    if (Platform.OS === "web") {
      executeDelete();
      return;
    }
    Alert.alert("Hapus Laporan", `Yakin ingin menghapus "${report.title}"?`, [
      { text: "Batal", style: "cancel" },
      { text: "Hapus", style: "destructive", onPress: executeDelete },
    ]);
  };

  const InfoRow = ({
    icon,
    label,
    value,
  }: {
    icon: string;
    label: string;
    value: string;
  }) => (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: theme.border,
      }}
    >
      <View
        style={{
          backgroundColor: theme.primarySubtle,
          borderRadius: 10,
          padding: 8,
          marginRight: 12,
        }}
      >
        <Ionicons name={icon as any} size={18} color={theme.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 12, color: theme.textSecondary }}>
          {label}
        </Text>
        <Text
          style={{
            fontSize: 14,
            fontWeight: "500",
            color: theme.text,
            marginTop: 2,
          }}
        >
          {value}
        </Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Pressable
              onPress={() =>
                router.canGoBack()
                  ? router.back()
                  : router.replace("/(app)" as any)
              }
            >
              <Ionicons name="arrow-back" size={24} color="#ffffff" />
            </Pressable>
            <Text style={[styles.headerTitle, { marginLeft: 16, fontSize: 20 }]}>
              Detail Laporan
            </Text>
          </View>
          <Pressable
            onPress={handleCopyCode}
            hitSlop={8}
            style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
          >
            <Text
              style={{
                color: theme.primaryLight,
                fontWeight: "bold",
                fontSize: 12,
              }}
            >
              {reportCode}
            </Text>
            <Ionicons
              name="copy-outline"
              size={14}
              color={theme.primaryLight}
            />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Status + Priority Badges */}
        <View style={[styles.card, { flexDirection: "row", gap: 10 }]}>
          <View
            style={[
              styles.badge,
              {
                backgroundColor: statusColor.bg,
                paddingHorizontal: 14,
                paddingVertical: 6,
              },
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                { color: statusColor.text, fontSize: 13 },
              ]}
            >
              ● {getStatusLabel(report.status)}
            </Text>
          </View>
          <View
            style={[
              styles.badge,
              {
                backgroundColor: priorityColor.bg,
                paddingHorizontal: 14,
                paddingVertical: 6,
              },
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                { color: priorityColor.text, fontSize: 13 },
              ]}
            >
              Prioritas:{" "}
              {report.priority.charAt(0).toUpperCase() +
                report.priority.slice(1)}
            </Text>
          </View>
        </View>

        {/* Judul & Deskripsi */}
        <View style={styles.card}>
          <Text
            style={{
              fontSize: 20,
              fontWeight: "bold",
              color: theme.text,
              marginBottom: 8,
            }}
          >
            {report.title}
          </Text>
          <Text
            style={{
              fontSize: 14,
              color: theme.textSecondary,
              lineHeight: 22,
            }}
          >
            {report.description}
          </Text>
        </View>

        {/* Info Detail */}
        <View style={styles.card}>
          <Text
            style={{
              fontSize: 16,
              fontWeight: "bold",
              color: theme.text,
              marginBottom: 4,
            }}
          >
            Informasi Laporan
          </Text>

          {report.reporter && (
            <InfoRow
              icon="person-circle-outline"
              label="Pelapor"
              value={`${report.reporter.name} (${report.reporter.nimNidn})`}
            />
          )}
          <InfoRow
            icon="pricetag-outline"
            label="Kategori"
            value={report.category?.name || "-"}
          />
          <InfoRow
            icon="location-outline"
            label="Lokasi"
            value={report.location?.name || "-"}
          />
          <InfoRow
            icon="calendar-outline"
            label="Tanggal Laporan"
            value={formatTanggal(report.createdAt)}
          />
          <InfoRow
            icon="refresh-outline"
            label="Terakhir Diperbarui"
            value={formatTanggal(report.updatedAt)}
          />
          {report.technician && (
            <InfoRow
              icon="person-outline"
              label="Teknisi Ditugaskan"
              value={report.technician.name}
            />
          )}
          {report.notes && (
            <InfoRow
              icon="chatbubble-outline"
              label="Catatan"
              value={report.notes}
            />
          )}
          {/* Modul 5 — titik GPS dari expo-location */}
          {report.gps && (
            <Pressable
              onPress={() =>
                Linking.openURL(
                  `https://www.google.com/maps/search/?api=1&query=${report.gps!.latitude},${report.gps!.longitude}`
                )
              }
            >
              <InfoRow
                icon="navigate-outline"
                label="Titik GPS (tap untuk buka Maps)"
                value={`${report.gps.latitude.toFixed(6)}, ${report.gps.longitude.toFixed(6)}${
                  report.gps.accuracy != null
                    ? ` (± ${Math.round(report.gps.accuracy)} m)`
                    : ""
                }`}
              />
            </Pressable>
          )}
          {/* Modul 5 — lampiran dari expo-document-picker */}
          {report.attachment && (
            <Pressable
              onPress={() =>
                handleShareFile(
                  report.attachment!.uri,
                  report.attachment!.mimeType
                )
              }
            >
              <InfoRow
                icon="document-attach-outline"
                label="Dokumen Pendukung (tap untuk bagikan)"
                value={`${report.attachment.name} • ${formatFileSize(
                  report.attachment.size
                )} • ${report.attachment.mimeType ?? "-"}`}
              />
            </Pressable>
          )}
        </View>

        {/* Modul 6 — Pengingat Lokal Terjadwal (10 Detik) & Pembatalan Spesifik */}
        <View style={styles.card}>
          <Text
            style={{
              fontSize: 15,
              fontWeight: "bold",
              color: theme.text,
              marginBottom: 4,
            }}
          >
            Pengingat Status Laporan
          </Text>
          <Text
            style={{
              fontSize: 12,
              color: theme.textSecondary,
              marginBottom: 12,
            }}
          >
            {scheduledNotifId
              ? "Pengingat aktif, notifikasi akan berbunyi dalam 10 detik."
              : "Atur notifikasi pengingat lokal agar tidak lupa memantau status perbaikan."}
          </Text>

          {scheduledNotifId ? (
            <Pressable
              onPress={handleCancelReminder}
              style={{
                backgroundColor: theme.dangerBg,
                borderWidth: 1,
                borderColor: theme.danger,
                borderRadius: 12,
                padding: 13,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <Ionicons
                name="notifications-off-outline"
                size={18}
                color={theme.dangerText}
              />
              <Text
                style={{
                  color: theme.dangerText,
                  fontWeight: "700",
                  fontSize: 13,
                }}
              >
                Batalkan Pengingat
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={handleScheduleReminder}
              disabled={isSchedulingReminder || isTemp}
              style={{
                backgroundColor: theme.primarySubtle,
                borderWidth: 1,
                borderColor: theme.primary,
                borderRadius: 12,
                padding: 13,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                opacity: isSchedulingReminder || isTemp ? 0.7 : 1,
              }}
            >
              {isSchedulingReminder ? (
                <ActivityIndicator size="small" color={theme.primary} />
              ) : (
                <Ionicons
                  name="alarm-outline"
                  size={18}
                  color={theme.primary}
                />
              )}
              <Text
                style={{
                  color: theme.primary,
                  fontWeight: "700",
                  fontSize: 13,
                }}
              >
                Ingatkan Saya Cek Status (10 Detik)
              </Text>
            </Pressable>
          )}
        </View>

        {/* Aksi Cloud: Update Status khusus Teknisi, Hapus khusus Pemilik */}
        {(canManageStatus || isOwner) && (
          <View style={{ flexDirection: "row", gap: 10, marginBottom: 14 }}>
            {canManageStatus && (
              <Pressable
                onPress={handleToggleResolve}
                disabled={isUpdating || isDeleting || isTemp}
                style={{
                  flex: 1,
                  backgroundColor: isResolved ? theme.warning : theme.success,
                  borderRadius: 12,
                  padding: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  opacity: isUpdating || isTemp ? 0.7 : 1,
                }}
              >
                {isUpdating ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Ionicons
                    name={isResolved ? "refresh" : "checkmark-done"}
                    size={18}
                    color="#ffffff"
                  />
                )}
                <Text
                  style={{ color: "#ffffff", fontWeight: "700", fontSize: 13 }}
                >
                  {isResolved ? "Buka Kembali" : "Tandai Selesai"}
                </Text>
              </Pressable>
            )}

            {isOwner && (
              <Pressable
                onPress={handleDeletePress}
                disabled={isDeleting || isUpdating || isTemp}
                style={{
                  flex: canManageStatus ? undefined : 1,
                  backgroundColor: theme.danger,
                  borderRadius: 12,
                  paddingHorizontal: 18,
                  paddingVertical: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  opacity: isDeleting || isTemp ? 0.7 : 1,
                }}
              >
                {isDeleting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Ionicons name="trash-outline" size={18} color="#ffffff" />
                )}
                <Text
                  style={{ color: "#ffffff", fontWeight: "700", fontSize: 13 }}
                >
                  Hapus Laporan
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {/* Foto bukti — Modul 5 (expo-camera) */}
        <View style={styles.card}>
          <Text
            style={{
              fontSize: 16,
              fontWeight: "bold",
              color: theme.text,
              marginBottom: 12,
            }}
          >
            Foto Bukti
          </Text>
          {report.photoUrl ? (
            <View>
              <Image
                source={{ uri: report.photoUrl }}
                style={{ width: "100%", height: 220, borderRadius: 12 }}
                resizeMode="cover"
              />
              <Pressable
                onPress={() => handleShareFile(report.photoUrl!, "image/jpeg")}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  marginTop: 10,
                  paddingVertical: 10,
                  borderRadius: 10,
                  backgroundColor: theme.primarySubtle,
                }}
              >
                <Ionicons
                  name="share-social-outline"
                  size={18}
                  color={theme.primary}
                />
                <Text
                  style={{
                    color: theme.primary,
                    fontWeight: "600",
                    fontSize: 13,
                  }}
                >
                  Bagikan Foto
                </Text>
              </Pressable>
            </View>
          ) : (
            <View
              style={{
                height: 160,
                backgroundColor: theme.inputBg,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 2,
                borderColor: theme.border,
                borderStyle: "dashed",
              }}
            >
              <Ionicons
                name="image-outline"
                size={48}
                color={theme.textSecondary}
              />
              <Text
                style={{
                  color: theme.textSecondary,
                  marginTop: 8,
                  fontSize: 13,
                }}
              >
                Belum ada foto yang diunggah
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}