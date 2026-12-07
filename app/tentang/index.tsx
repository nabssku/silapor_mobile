// =============================================
// HALAMAN TENTANG SILAPOR (Public Route — Bebas Route Guard)
// Dapat diakses sebelum maupun sesudah login.
// =============================================

import { Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTheme } from "../../context/ThemeContext";
import { useAuth } from "../../context/AuthContext";

const FEATURES = [
  {
    icon: "shield-checkmark-outline",
    title: "Penyimpanan Sesi Terenkripsi",
    description:
      "Token sesi pengguna disimpan aman menggunakan Expo SecureStore (Keychain iOS / Keystore Android).",
  },
  {
    icon: "cloud-done-outline",
    title: "Sinkronisasi Cloud & RLS",
    description:
      "Laporan tersimpan di PostgreSQL Supabase dan dilindungi Row Level Security (RLS) berbasis auth.uid().",
  },
  {
    icon: "flash-outline",
    title: "Pelaporan Fasilitas Kampus",
    description:
      "Civitas akademika dapat melaporkan kerusakan fasilitas kampus beserta kategori, lokasi, dan prioritas.",
  },
] as const;

export default function TentangScreen() {
  const router = useRouter();
  const { theme, styles, isDark, toggleTheme } = useTheme();
  const { session } = useAuth();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace((session ? "/(app)" : "/(auth)/login") as any);
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
            <Pressable onPress={handleBack} hitSlop={8}>
              <Ionicons name="arrow-back" size={24} color="#ffffff" />
            </Pressable>
            <Text style={[styles.headerTitle, { marginLeft: 16, fontSize: 20 }]}>
              Tentang SiLapor
            </Text>
          </View>

          <Pressable
            onPress={toggleTheme}
            accessibilityLabel="Ganti tema terang / gelap"
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: "rgba(255, 255, 255, 0.16)",
              borderWidth: 1,
              borderColor: "rgba(255, 255, 255, 0.25)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons
              name={isDark ? "sunny" : "moon"}
              size={18}
              color="#ffffff"
            />
          </Pressable>
        </View>
        <Text style={styles.headerSubtitle}>
          Halaman Informasi Publik (Tanpa Route Guard)
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Status Akses */}
        <View
          style={[
            styles.card,
            {
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              backgroundColor: theme.primarySubtle,
              borderColor: theme.primary,
            },
          ]}
        >
          <Ionicons
            name={session ? "lock-open-outline" : "globe-outline"}
            size={24}
            color={theme.primary}
          />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: theme.text }}>
              Status Sesi: {session ? "Sudah Login" : "Belum Login (Tamu)"}
            </Text>
            <Text
              style={{
                fontSize: 12,
                color: theme.textSecondary,
                marginTop: 2,
              }}
            >
              Halaman ini dikecualikan dari Route Guard sehingga dapat dibuka baik
              sebelum maupun sesudah login.
            </Text>
          </View>
        </View>

        {/* Deskripsi Aplikasi */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>SiLapor Mobile v1.0</Text>
          <Text style={styles.cardDescription}>
            Sistem Pelaporan Fasilitas Kampus Universitas Muhammadiyah Malang
            (UMM). Dibangun menggunakan Expo Router, TypeScript, Expo
            SecureStore, dan Supabase PostgreSQL.
          </Text>
        </View>

        {/* Daftar Fitur */}
        {FEATURES.map((item) => (
          <View
            key={item.title}
            style={[
              styles.card,
              { flexDirection: "row", alignItems: "flex-start", gap: 12 },
            ]}
          >
            <View
              style={{
                backgroundColor: theme.primarySubtle,
                borderRadius: 12,
                padding: 10,
              }}
            >
              <Ionicons name={item.icon} size={22} color={theme.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardDescription}>{item.description}</Text>
            </View>
          </View>
        ))}

        {/* Tombol Kembali */}
        <Pressable
          onPress={handleBack}
          style={{
            backgroundColor: theme.primary,
            borderRadius: 14,
            padding: 15,
            alignItems: "center",
            marginTop: 8,
          }}
        >
          <Text style={{ color: "#ffffff", fontSize: 15, fontWeight: "bold" }}>
            {session ? "Kembali ke Beranda" : "Kembali ke Halaman Masuk"}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
