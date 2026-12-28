// =============================================
// DASHBOARD ADMIN — Laporan tahunan (Role: admin)
// =============================================

import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import CategoryPieChart from "../../../components/admin/CategoryPieChart";
import MonthlyBarChart from "../../../components/admin/MonthlyBarChart";
import { useAuth } from "../../../context/AuthContext";
import { useTheme } from "../../../context/ThemeContext";
import {
  AnnualSummary,
  fetchAnnualSummary,
  fetchFirstReportYear,
} from "../../../functions";

const ADMIN_MENU = [
  { label: "Semua Laporan", icon: "list", route: "/laporan" },
  { label: "Kelola Akun", icon: "people", route: "/admin/akun" },
  { label: "Tambah Teknisi", icon: "person-add", route: "/admin/tambah-teknisi" },
  { label: "Kategori & Lokasi", icon: "grid", route: "/admin/kategori-lokasi" },
] as const;

const headerButtonStyle = {
  width: 44,
  height: 44,
  borderRadius: 22,
  backgroundColor: "rgba(255, 255, 255, 0.15)",
  alignItems: "center",
  justifyContent: "center",
} as const;

export default function AdminDashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme, styles, isDark, toggleTheme } = useTheme();
  const { user, signOut } = useAuth();

  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [firstYear, setFirstYear] = useState(currentYear);
  const [result, setResult] = useState<{
    year: number;
    summary: AnnualSummary;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  // Dimuat ulang setiap halaman difokuskan, tahun diganti, atau layar ditarik
  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      setError(null);
      Promise.all([fetchAnnualSummary(year), fetchFirstReportYear()])
        .then(([summary, first]) => {
          if (!isActive) return;
          setResult({ year, summary });
          setFirstYear(Math.min(first ?? currentYear, currentYear));
        })
        .catch((err) => {
          if (!isActive) return;
          setError(
            err instanceof Error ? err.message : "Gagal memuat laporan tahunan."
          );
        })
        .finally(() => {
          if (isActive) setIsRefreshing(false);
        });
      return () => {
        isActive = false;
      };
    }, [year, reloadKey, currentYear])
  );

  const reload = () => {
    setIsRefreshing(true);
    setReloadKey((key) => key + 1);
  };

  const displayName =
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "Admin";

  const performSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await signOut();
    } catch {
      Alert.alert("Gagal Keluar", "Tidak dapat mengakhiri sesi saat ini.");
    } finally {
      setIsSigningOut(false);
    }
  };

  const handleSignOutPress = () => {
    if (Platform.OS === "web") {
      performSignOut();
      return;
    }
    Alert.alert("Keluar dari SiLapor", "Apakah Anda yakin ingin keluar?", [
      { text: "Batal", style: "cancel" },
      { text: "Keluar", style: "destructive", onPress: performSignOut },
    ]);
  };

  const summary = result?.year === year ? result.summary : null;
  const topLocations = summary?.byLocation.slice(0, 5) ?? [];

  const renderYearButton = (step: -1 | 1) => {
    const target = year + step;
    const isDisabled = target < firstYear || target > currentYear;
    return (
      <Pressable
        onPress={() => setYear(target)}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={`Lihat tahun ${target}`}
        style={{
          width: 44,
          height: 44,
          alignItems: "center",
          justifyContent: "center",
          opacity: isDisabled ? 0.3 : 1,
        }}
      >
        <Ionicons
          name={step === -1 ? "chevron-back" : "chevron-forward"}
          size={20}
          color={theme.text}
        />
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={reload}
            tintColor={theme.primary}
          />
        }
      >
        <View style={styles.header}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text
                style={[styles.headerTitle, { fontSize: 22 }]}
                numberOfLines={1}
              >
                {displayName}
              </Text>
              <Text style={[styles.headerSubtitle, { color: "#94a3b8" }]}>
                Admin SiLapor
              </Text>
            </View>
            <Pressable
              onPress={toggleTheme}
              accessibilityRole="button"
              accessibilityLabel="Ganti tema terang / gelap"
              style={headerButtonStyle}
            >
              <Ionicons
                name={isDark ? "sunny" : "moon"}
                size={18}
                color="#ffffff"
              />
            </Pressable>
            <Pressable
              onPress={handleSignOutPress}
              disabled={isSigningOut}
              accessibilityRole="button"
              accessibilityLabel="Keluar akun"
              style={headerButtonStyle}
            >
              {isSigningOut ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Ionicons name="log-out-outline" size={18} color="#ffffff" />
              )}
            </Pressable>
          </View>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginBottom: 12,
            }}
          >
            <Text
              style={{
                flex: 1,
                fontSize: 18,
                fontWeight: "bold",
                color: theme.text,
              }}
            >
              Laporan tahunan
            </Text>
            {renderYearButton(-1)}
            <Text
              style={{ fontSize: 16, fontWeight: "700", color: theme.text }}
            >
              {year}
            </Text>
            {renderYearButton(1)}
          </View>

          {error && (
            <View style={[styles.card, { backgroundColor: theme.dangerBg }]}>
              <Text style={{ fontSize: 13, color: theme.dangerText }}>
                {error}
              </Text>
              <Pressable
                onPress={reload}
                accessibilityRole="button"
                style={{ minHeight: 44, justifyContent: "center" }}
              >
                <Text style={{ fontWeight: "700", color: theme.dangerText }}>
                  Coba lagi
                </Text>
              </Pressable>
            </View>
          )}

          {!summary && !error && (
            <View style={{ alignItems: "center", paddingVertical: 48, gap: 12 }}>
              <ActivityIndicator size="large" color={theme.primary} />
              <Text style={{ fontSize: 13, color: theme.textSecondary }}>
                Memuat laporan tahun {year}...
              </Text>
            </View>
          )}

          {summary?.total === 0 && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                Belum ada laporan di tahun {year}
              </Text>
              <Text style={styles.cardDescription}>
                Grafik akan terisi setelah ada laporan kerusakan yang masuk.
              </Text>
            </View>
          )}

          {summary && summary.total > 0 && (
            <>
              <View style={styles.card}>
                <Text style={{ fontSize: 14, color: theme.textSecondary }}>
                  <Text
                    style={{
                      fontSize: 32,
                      fontWeight: "bold",
                      color: theme.text,
                    }}
                  >
                    {summary.total}
                  </Text>{" "}
                  laporan masuk
                </Text>
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    marginTop: 12,
                    rowGap: 12,
                  }}
                >
                  {(
                    [
                      ["Menunggu", summary.byStatus.pending],
                      ["Diproses", summary.byStatus.in_progress],
                      ["Selesai", summary.byStatus.resolved],
                      ["Ditolak", summary.byStatus.rejected],
                    ] as const
                  ).map(([label, count]) => (
                    <View key={label} style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 18,
                          fontWeight: "700",
                          color: theme.text,
                        }}
                      >
                        {count}
                      </Text>
                      <Text
                        style={{ fontSize: 12, color: theme.textSecondary }}
                      >
                        {label}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  Kategori yang paling sering rusak
                </Text>
                <CategoryPieChart data={summary.byCategory} />
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Laporan masuk per bulan</Text>
                <MonthlyBarChart key={year} data={summary.byMonth} />
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  Lokasi dengan laporan terbanyak
                </Text>
                {topLocations.map((item, index) => (
                  <View
                    key={item.id}
                    style={{
                      flexDirection: "row",
                      paddingVertical: 10,
                      borderTopWidth: index === 0 ? 0 : 1,
                      borderTopColor: theme.border,
                    }}
                  >
                    <Text style={{ flex: 1, fontSize: 14, color: theme.text }}>
                      {item.name}
                    </Text>
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: "700",
                        color: theme.text,
                      }}
                    >
                      {item.count}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <View
        style={{
          flexDirection: "row",
          paddingTop: 8,
          paddingBottom: 8 + insets.bottom,
          backgroundColor: theme.card,
          borderTopWidth: 1,
          borderTopColor: theme.border,
        }}
      >
        {ADMIN_MENU.map((item) => (
          <Pressable
            key={item.route}
            onPress={() => router.push(item.route as any)}
            accessibilityRole="button"
            style={{
              flex: 1,
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name={item.icon} size={22} color={theme.primary} />
            <Text
              style={{
                fontSize: 12,
                marginTop: 2,
                fontWeight: "600",
                color: theme.text,
                textAlign: "center",
                paddingHorizontal: 2,
              }}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
