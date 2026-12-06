// =============================================
// LOCATION PICKER — Modul 5: Location/GPS Access (expo-location)
// Dipakai di halaman Buat Laporan untuk menandai titik GPS kerusakan.
// =============================================
//
// TABLE OF CONTENTS
// 1.1 IMPORT SECTION
// 1.2 EXPORT DEFAULT FUNCTION
//     2.1 State
//     2.2 Function getLocation (permission -> ambil lokasi -> simpan ke state)
//     2.3 Main Render
//         3.1 Main View
//             4.1 Judul
//             4.2 Tombol Ambil Lokasi
//             4.3 Informasi lokasi (conditional rendering, location bisa null)

// 1.1 IMPORT SECTION
import { useState } from "react";
import { ActivityIndicator, Alert, Linking, Platform, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useTheme } from "../../context/ThemeContext";
import { DeviceLocation } from "../../types";
import { errorFeedback, successFeedback, tapFeedback } from "../../functions/haptics";

interface LocationPickerProps {
  value: DeviceLocation | null;
  onChange: (location: DeviceLocation | null) => void;
  disabled?: boolean;
}

function showMessage(title: string, message: string): void {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined") window.alert(`${title}\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

// 1.2 EXPORT DEFAULT FUNCTION
export default function LocationPicker({ value, onChange, disabled }: LocationPickerProps) {
  const { theme } = useTheme();

  // 2.1 State — status loading saat GPS sedang mencari sinyal
  const [isLocating, setIsLocating] = useState(false);

  // 2.2 Function getLocation
  const getLocation = async (): Promise<void> => {
    if (isLocating) return;
    tapFeedback();

    // a. Minta izin lokasi foreground -> Promise<LocationPermissionResponse>
    const { status } = await Location.requestForegroundPermissionsAsync();

    // b. Cek PermissionStatus: jika bukan "granted", hentikan proses
    if (status !== "granted") {
      errorFeedback();
      showMessage(
        "Izin Lokasi Ditolak",
        "SiLapor membutuhkan izin lokasi untuk menandai titik kerusakan. Aktifkan di pengaturan perangkat."
      );
      return;
    }

    // c. Ambil lokasi saat ini -> Promise<LocationObject>
    setIsLocating(true);
    try {
      const location: Location.LocationObject = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      // d. Simpan latitude, longitude, accuracy dari property coords
      onChange({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy,
      });
      successFeedback();
    } catch (error) {
      errorFeedback();
      showMessage(
        "Gagal Mengambil Lokasi",
        error instanceof Error ? error.message : "Pastikan GPS perangkat aktif."
      );
    } finally {
      setIsLocating(false);
    }
  };

  const openInMaps = (): void => {
    if (!value) return;
    Linking.openURL(
      `https://www.google.com/maps/search/?api=1&query=${value.latitude},${value.longitude}`
    );
  };

  // 2.3 Main Render
  return (
    // 3.1 Main View
    <View>
      {/* 4.1 Judul */}
      <Text style={{ fontSize: 14, fontWeight: "600", color: theme.text, marginBottom: 4 }}>
        Titik GPS Kerusakan (opsional)
      </Text>
      <Text style={{ fontSize: 12, color: theme.textSecondary, marginBottom: 12 }}>
        Tandai posisi persis kerusakan agar teknisi mudah menemukannya.
      </Text>

      {/* 4.2 Tombol Ambil Lokasi */}
      <Pressable
        onPress={getLocation}
        disabled={disabled || isLocating}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          paddingVertical: 12,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: theme.primary,
          backgroundColor: theme.primarySubtle,
          opacity: disabled || isLocating ? 0.6 : 1,
        }}
      >
        {isLocating ? (
          <ActivityIndicator size="small" color={theme.primary} />
        ) : (
          <Ionicons name="locate" size={18} color={theme.primary} />
        )}
        <Text style={{ color: theme.primary, fontWeight: "600", fontSize: 14 }}>
          {isLocating ? "Mencari sinyal GPS..." : value ? "Perbarui Lokasi" : "Ambil Lokasi Saat Ini"}
        </Text>
      </Pressable>

      {/* 4.3 Informasi lokasi — hanya dirender jika value tidak null */}
      {value && (
        <View
          style={{
            marginTop: 12,
            padding: 12,
            borderRadius: 12,
            backgroundColor: theme.inputBg,
            borderWidth: 1,
            borderColor: theme.border,
            gap: 4,
          }}
        >
          <Text style={{ color: theme.text, fontSize: 13 }}>
            Latitude: <Text style={{ fontWeight: "700" }}>{value.latitude.toFixed(6)}</Text>
          </Text>
          <Text style={{ color: theme.text, fontSize: 13 }}>
            Longitude: <Text style={{ fontWeight: "700" }}>{value.longitude.toFixed(6)}</Text>
          </Text>
          <Text style={{ color: theme.text, fontSize: 13 }}>
            Akurasi:{" "}
            <Text style={{ fontWeight: "700" }}>
              {value.accuracy != null ? `± ${Math.round(value.accuracy)} m` : "-"}
            </Text>
          </Text>
          <View style={{ flexDirection: "row", gap: 16, marginTop: 6 }}>
            <Pressable onPress={openInMaps} hitSlop={6}>
              <Text style={{ color: theme.primary, fontWeight: "600", fontSize: 13 }}>
                Lihat di Maps
              </Text>
            </Pressable>
            <Pressable onPress={() => onChange(null)} disabled={disabled} hitSlop={6}>
              <Text style={{ color: theme.dangerText, fontWeight: "600", fontSize: 13 }}>
                Hapus
              </Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}
