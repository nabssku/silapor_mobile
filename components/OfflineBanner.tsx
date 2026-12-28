// =============================================
// OFFLINE BANNER — Indikator global mode offline & antrean sinkronisasi
// Tampil saat perangkat offline atau masih ada laporan di antrean offline.
// =============================================

import { ActivityIndicator, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNetwork } from "../context/NetworkContext";
import { useReports } from "../context/ReportContext";
import { useTheme } from "../context/ThemeContext";

export default function OfflineBanner() {
  const { isOnline, isReady } = useNetwork();
  const { pendingQueue, isSyncingPending } = useReports();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  const pendingCount = pendingQueue.filter(
    (item) => item.status === "pending"
  ).length;
  const failedCount = pendingQueue.filter(
    (item) => item.status === "failed"
  ).length;

  if (!isReady) return null;
  if (isOnline && pendingQueue.length === 0) return null;

  let backgroundColor = theme.warningBg;
  let textColor = theme.warningText;
  let icon: keyof typeof Ionicons.glyphMap = "cloud-offline-outline";
  let message = "Mode Offline — menampilkan data tersimpan.";

  if (!isOnline) {
    if (pendingCount > 0 || failedCount > 0) {
      const parts: string[] = [];
      if (pendingCount > 0) parts.push(`${pendingCount} menunggu sinkronisasi`);
      if (failedCount > 0) parts.push(`${failedCount} gagal dikirim`);
      message = `Mode Offline — ${parts.join(", ")}.`;
    }
    if (failedCount > 0 && pendingCount === 0) {
      backgroundColor = theme.dangerBg;
      textColor = theme.dangerText;
      icon = "alert-circle-outline";
    }
  } else if (isSyncingPending) {
    backgroundColor = theme.infoBg;
    textColor = theme.infoText;
    icon = "cloud-upload-outline";
    message = `Menyinkronkan ${pendingCount || pendingQueue.length} laporan offline...`;
  } else if (failedCount > 0 && pendingCount === 0) {
    backgroundColor = theme.dangerBg;
    textColor = theme.dangerText;
    icon = "alert-circle-outline";
    message = `${failedCount} laporan gagal dikirim. Buka draf untuk mencoba lagi.`;
  } else if (failedCount > 0) {
    message = `${pendingCount} laporan menunggu sinkronisasi, ${failedCount} gagal dikirim.`;
  } else {
    backgroundColor = theme.infoBg;
    textColor = theme.infoText;
    icon = "cloud-upload-outline";
    message = `${pendingCount} laporan menunggu sinkronisasi otomatis...`;
  }

  return (
    <View
      accessibilityRole="alert"
      style={{
        paddingTop: insets.top,
        backgroundColor,
        borderBottomWidth: 1,
        borderBottomColor: textColor + "33",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          paddingHorizontal: 14,
          paddingVertical: 7,
        }}
      >
        {isOnline && isSyncingPending ? (
          <ActivityIndicator size="small" color={textColor} />
        ) : (
          <Ionicons name={icon} size={15} color={textColor} />
        )}
        <Text
          numberOfLines={2}
          style={{
            flexShrink: 1,
            fontSize: 12,
            fontWeight: "600",
            color: textColor,
            textAlign: "center",
          }}
        >
          {message}
        </Text>
      </View>
    </View>
  );
}
