// =============================================
// CAMERA CAPTURE — Modul 5: Camera Access (expo-camera + expo-image-picker)
// Dipakai di halaman Buat Laporan untuk memotret / memilih foto bukti kerusakan.
// =============================================
//
// TABLE OF CONTENTS
// 1.1 IMPORT SECTION
// 1.2 EXPORT DEFAULT FUNCTION CameraCapture (kartu foto bukti + Modal kamera)
//     2.1 State (isCameraOpen)
//     2.2 Functions (openCamera, handleCaptured, pickFromGallery)
//     2.3 Main Render (preview foto / tombol buka kamera + Modal)
// 1.3 FUNCTION CameraScreen (isi Modal)
//     2.1 State & Ref (permission, facing, isCapturing, cameraRef)
//     2.2 Functions (toggleCameraFacing, takePicture)
//     2.3 Conditional Rendering (permission loading / belum diberikan)
//     2.4 Main Render (CameraView + kontrol)
// 1.4 STYLESHEET SECTION

// 1.1 IMPORT SECTION
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { CameraType, CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { useTheme } from "../../context/ThemeContext";
import { errorFeedback, successFeedback, tapFeedback } from "../../functions/haptics";

interface CameraCaptureProps {
  photoUri: string | null;
  onChange: (uri: string | null) => void;
  disabled?: boolean;
}

// 1.2 EXPORT DEFAULT FUNCTION
export default function CameraCapture({ photoUri, onChange, disabled }: CameraCaptureProps) {
  const { theme } = useTheme();

  // 2.1 State
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  // 2.2 Functions
  const openCamera = (): void => {
    tapFeedback();
    setIsCameraOpen(true);
  };

  const handleCaptured = (uri: string): void => {
    onChange(uri);
    setIsCameraOpen(false);
  };

  // expo-image-picker: pilih foto yang sudah ada di galeri
  const pickFromGallery = async (): Promise<void> => {
    tapFeedback();
    // a. Minta izin akses galeri
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      errorFeedback();
      Alert.alert("Izin Galeri Ditolak", "Aktifkan izin galeri di pengaturan HP.");
      return;
    }

    // b. Buka galeri — user bisa crop foto sebelum dipilih
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.6,
    });

    // c. canceled = true jika user menutup galeri tanpa memilih
    if (!result.canceled) {
      successFeedback();
      onChange(result.assets[0].uri);
    }
  };

  // 2.3 Main Render
  return (
    <View>
      <Text style={{ fontSize: 14, fontWeight: "600", color: theme.text, marginBottom: 12 }}>
        Foto Bukti (opsional)
      </Text>

      {photoUri ? (
        <View>
          <Image
            source={{ uri: photoUri }}
            style={{ width: "100%", height: 200, borderRadius: 12 }}
            resizeMode="cover"
          />
          <View style={{ flexDirection: "row", gap: 16, marginTop: 10 }}>
            <Pressable onPress={openCamera} disabled={disabled} hitSlop={6}>
              <Text style={{ color: theme.primary, fontWeight: "600", fontSize: 13 }}>
                Ambil Ulang
              </Text>
            </Pressable>
            <Pressable onPress={pickFromGallery} disabled={disabled} hitSlop={6}>
              <Text style={{ color: theme.primary, fontWeight: "600", fontSize: 13 }}>
                Ganti dari Galeri
              </Text>
            </Pressable>
            <Pressable onPress={() => onChange(null)} disabled={disabled} hitSlop={6}>
              <Text style={{ color: theme.dangerText, fontWeight: "600", fontSize: 13 }}>
                Hapus Foto
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 10 }}>
          {[
            { icon: "camera-outline", label: "Ambil Foto", onPress: openCamera },
            { icon: "images-outline", label: "Pilih dari Galeri", onPress: pickFromGallery },
          ].map((item) => (
            <Pressable
              key={item.label}
              onPress={item.onPress}
              disabled={disabled}
              style={{
                flex: 1,
                height: 110,
                backgroundColor: theme.inputBg,
                borderRadius: 12,
                borderWidth: 2,
                borderColor: theme.border,
                borderStyle: "dashed",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name={item.icon as any} size={32} color={theme.textSecondary} />
              <Text style={{ color: theme.textSecondary, fontSize: 13, marginTop: 8 }}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      <Modal
        visible={isCameraOpen}
        animationType="slide"
        onRequestClose={() => setIsCameraOpen(false)}
      >
        {isCameraOpen && (
          <CameraScreen
            onCaptured={handleCaptured}
            onClose={() => setIsCameraOpen(false)}
          />
        )}
      </Modal>
    </View>
  );
}

// 1.3 FUNCTION CameraScreen
function CameraScreen({
  onCaptured,
  onClose,
}: {
  onCaptured: (uri: string) => void;
  onClose: () => void;
}) {
  const { theme } = useTheme();

  // 2.1 State & Ref
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>("back");
  const [isCapturing, setIsCapturing] = useState(false);
  const cameraRef = useRef<CameraView>(null);

  // 2.2 Functions
  const toggleCameraFacing = (): void => {
    tapFeedback();
    setFacing((current) => (current === "back" ? "front" : "back"));
  };

  const takePicture = async (): Promise<void> => {
    if (!cameraRef.current || isCapturing) return;
    setIsCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.6 });
      if (photo?.uri) {
        successFeedback();
        onCaptured(photo.uri);
      }
    } catch {
      errorFeedback();
    } finally {
      setIsCapturing(false);
    }
  };

  // 2.3 Conditional Rendering
  // a. permission === null -> hook masih memuat status izin
  if (!permission) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  // b. Izin belum diberikan -> tampilkan tombol untuk meminta izin
  if (!permission.granted) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background, padding: 24 }]}>
        <Ionicons name="camera-outline" size={56} color={theme.textSecondary} />
        <Text style={{ color: theme.text, fontSize: 15, textAlign: "center", marginVertical: 16 }}>
          SiLapor membutuhkan izin kamera untuk memotret bukti kerusakan fasilitas.
        </Text>
        <Pressable
          onPress={async () => {
            const result = await requestPermission();
            if (!result.granted) errorFeedback();
          }}
          style={{ backgroundColor: theme.primary, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 24 }}
        >
          <Text style={{ color: "#ffffff", fontWeight: "700" }}>Izinkan Kamera</Text>
        </Pressable>
        <Pressable onPress={onClose} style={{ marginTop: 16 }}>
          <Text style={{ color: theme.textSecondary }}>Batal</Text>
        </Pressable>
      </View>
    );
  }

  // 2.4 Main Render — izin sudah diberikan
  // flex: 1 wajib, tanpa ukuran CameraView tidak terlihat (lihat debugging di modul)
  return (
    <View style={styles.container}>
      <CameraView ref={cameraRef} style={styles.camera} facing={facing} />

      <Pressable onPress={onClose} style={styles.closeButton} hitSlop={10}>
        <Ionicons name="close" size={28} color="#ffffff" />
      </Pressable>

      <View style={styles.controls}>
        <View style={styles.sideSlot} />
        <Pressable
          onPress={takePicture}
          disabled={isCapturing}
          style={[styles.shutter, { opacity: isCapturing ? 0.5 : 1 }]}
        >
          {isCapturing && <ActivityIndicator color="#0f172a" />}
        </Pressable>
        <Pressable onPress={toggleCameraFacing} style={styles.sideSlot}>
          <Ionicons name="camera-reverse-outline" size={30} color="#ffffff" />
          <Text style={styles.flipLabel}>{facing === "back" ? "Depan" : "Belakang"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// 1.4 STYLESHEET SECTION
const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { flex: 1, backgroundColor: "#000000" },
  camera: { flex: 1 },
  closeButton: {
    position: "absolute",
    top: 48,
    left: 20,
    backgroundColor: "rgba(0,0,0,0.4)",
    borderRadius: 20,
    padding: 6,
  },
  controls: {
    position: "absolute",
    bottom: 40,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
  },
  sideSlot: { width: 72, alignItems: "center" },
  shutter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#ffffff",
    borderWidth: 5,
    borderColor: "rgba(255,255,255,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  flipLabel: { color: "#ffffff", fontSize: 11, marginTop: 2 },
});
