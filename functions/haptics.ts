// =============================================
// HAPTIC FEEDBACK — Modul 5: Library Device Access Tambahan (expo-haptics)
// Mengakses motor getar (Taptic Engine / Vibrator) perangkat lewat API native.
// =============================================
//
// TABLE OF CONTENTS
// 1.1 IMPORT SECTION
// 1.2 HELPER: isHapticsSupported
// 1.3 EXPORTED FUNCTIONS (tapFeedback, successFeedback, errorFeedback)
//
// Catatan: expo-haptics tidak membutuhkan permission runtime, tetapi tidak
// tersedia di Web. Karena itu setiap pemanggilan dibungkus try/catch agar
// aplikasi tidak crash jika perangkat tidak mendukung getaran.

// 1.1 IMPORT SECTION
import { Platform } from "react-native";
import * as Haptics from "expo-haptics";

// 1.2 HELPER
const isHapticsSupported = (): boolean => Platform.OS !== "web";

// 1.3 EXPORTED FUNCTIONS

/** Getaran ringan saat user menekan tombol aksi perangkat (GPS, kamera, file). */
export async function tapFeedback(): Promise<void> {
  if (!isHapticsSupported()) return;
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Perangkat tidak mendukung haptic — abaikan
  }
}

/** Pola getar "sukses" (misalnya foto berhasil diambil, laporan terkirim). */
export async function successFeedback(): Promise<void> {
  if (!isHapticsSupported()) return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // abaikan
  }
}

/** Pola getar "error" (misalnya permission ditolak, validasi gagal). */
export async function errorFeedback(): Promise<void> {
  if (!isHapticsSupported()) return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  } catch {
    // abaikan
  }
}
