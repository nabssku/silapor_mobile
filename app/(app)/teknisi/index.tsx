// =============================================
// DASHBOARD TEKNISI — Antrean & Penanganan Laporan Masuk (Role: teknisi)
// =============================================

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
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { useTheme } from "../../../context/ThemeContext";
import { useReports } from "../../../context/ReportContext";
import { useAuth } from "../../../context/AuthContext";
import { useNetwork } from "../../../context/NetworkContext";
import {
  PaginatedReportFilter,
  usePaginatedReports,
} from "../../../hooks/usePaginatedReports";
import { Report, ReportStatus } from "../../../types";
import {
  waktuRelatif,
  getStatusLabel,
  getStatusColor,
  getPriorityColor,
  generateReportCode,
} from "../../../functions";

type StatusFilter = "all" | ReportStatus;

const STATUS_FILTERS: { label: string; value: StatusFilter }[] = [
  { label: "Semua", value: "all" },
  { label: "Menunggu", value: "pending" },
  { label: "Diproses", value: "in_progress" },
  { label: "Selesai", value: "resolved" },
  { label: "Ditolak", value: "rejected" },
];

const getGreeting = (): string => {
  const now = new Date().getHours();
  if (now >= 4 && now < 11) return "Pagi";
  if (now >= 11 && now < 15) return "Siang";
  if (now >= 15 && now < 18) return "Sore";
  return "Malam";
};

const getInitials = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TK";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

// Ringkas angka besar agar tidak merusak layout kartu statistik
// Contoh: 77456 -> "77K", 1250000 -> "1,3M"
const formatCompactCount = (value: number): string => {
  if (!Number.isFinite(value)) return "0";
  const abs = Math.abs(value);
  if (abs < 1000) return String(value);
  if (abs < 1_000_000) return `${Math.floor(value / 1000)}K`;
  const millions = (value / 1_000_000).toFixed(1).replace(/\.0$/, "");
  return `${millions.replace(".", ",")}M`;
};

const TechnicianReportCard = ({ item }: { item: Report }) => {
  const router = useRouter();
  const { theme, styles } = useTheme();
  const statusColor = getStatusColor(item.status);
  const priorityColor = getPriorityColor(item.priority);

  return (
    <Pressable
      onPress={() => router.push(`/(app)/detail/${item.id}` as any)}
      style={[
        styles.card,
        { flexDirection: "row", alignItems: "flex-start" },
      ]}
    >
      {/* Icon laporan */}
      <View
        style={{
          backgroundColor: theme.primarySubtle,
          borderRadius: 12,
          padding: 10,
          marginRight: 12,
        }}
      >
        <Ionicons
          name={item.status === "resolved" ? "checkmark-circle" : "construct"}
          size={22}
          color={item.status === "resolved" ? theme.success : theme.primary}
        />
      </View>

      {/* Informasi antrean */}
      <View style={{ flex: 1 }}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              fontSize: 11,
              color: theme.textSecondary,
              fontWeight: "600",
            }}
          >
            {generateReportCode(item.id.slice(0, 8))}
          </Text>
          <View
            style={[
              styles.badge,
              { backgroundColor: statusColor.bg, flexShrink: 0 },
            ]}
          >
            <Text style={[styles.badgeText, { color: statusColor.text }]}>
              {getStatusLabel(item.status)}
            </Text>
          </View>
        </View>

        <Text style={styles.cardTitle} numberOfLines={1}>
          {item.title}
        </Text>

        <Text style={styles.cardDescription} numberOfLines={2}>
          {item.description}
        </Text>

        {/* Prioritas + Kategori */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 6,
            marginTop: 8,
          }}
        >
          <View
            style={[
              styles.badge,
              {
                backgroundColor: priorityColor.bg,
                paddingHorizontal: 8,
                paddingVertical: 3,
              },
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                { color: priorityColor.text, fontSize: 11 },
              ]}
            >
              Prioritas:{" "}
              {item.priority.charAt(0).toUpperCase() + item.priority.slice(1)}
            </Text>
          </View>

          {item.category?.name && (
            <View
              style={[
                styles.badge,
                {
                  backgroundColor: theme.inputBg,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11,
                  color: theme.textSecondary,
                  fontWeight: "600",
                }}
              >
                {item.category.name}
              </Text>
            </View>
          )}
        </View>

        {/* Pelapor, Lokasi, & Waktu */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            flexWrap: "wrap",
            marginTop: 8,
            columnGap: 12,
            rowGap: 4,
          }}
        >
          {item.reporter?.name && (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Ionicons
                name="person-outline"
                size={13}
                color={theme.textSecondary}
              />
              <Text
                style={{
                  fontSize: 12,
                  color: theme.textSecondary,
                  marginLeft: 3,
                }}
                numberOfLines={1}
              >
                {item.reporter.name}
              </Text>
            </View>
          )}

          {item.location?.name && (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Ionicons
                name="location-outline"
                size={13}
                color={theme.textSecondary}
              />
              <Text
                style={{
                  fontSize: 12,
                  color: theme.textSecondary,
                  marginLeft: 3,
                }}
                numberOfLines={1}
              >
                {item.location.name}
              </Text>
            </View>
          )}

          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Ionicons
              name="time-outline"
              size={13}
              color={theme.textSecondary}
            />
            <Text
              style={{
                fontSize: 12,
                color: theme.textSecondary,
                marginLeft: 3,
              }}
            >
              {waktuRelatif(item.createdAt)}
            </Text>
          </View>
        </View>

        {/* Petunjuk aksi */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "flex-end",
            marginTop: 10,
            paddingTop: 8,
            borderTopWidth: 1,
            borderTopColor: theme.border,
            gap: 4,
          }}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: "600",
              color: theme.primary,
            }}
          >
            Tinjau & ubah status
          </Text>
          <Ionicons name="chevron-forward" size={14} color={theme.primary} />
        </View>
      </View>
    </Pressable>
  );
};

export default function TechnicianDashboardScreen() {
  const router = useRouter();
  const { theme, styles, isDark, toggleTheme } = useTheme();
  const { user, signOut } = useAuth();
  const { isOnline } = useNetwork();
  const { stats: reportStats, statsError, refreshStats } = useReports();

  const [selectedFilter, setSelectedFilter] = useState<StatusFilter>("pending");
  const [isSigningOut, setIsSigningOut] = useState(false);

  const filter = useMemo<PaginatedReportFilter>(
    () => ({
      statuses: selectedFilter === "all" ? null : [selectedFilter],
    }),
    [selectedFilter]
  );

  const {
    reports,
    total,
    isLoading: isLoadingReports,
    isRefreshing,
    isLoadingMore,
    hasMore,
    error: reportsError,
    fromCache,
    offlineNotice,
    refresh: refreshQueue,
    loadMore,
  } = usePaginatedReports({ filter, pageSize: 25 });

  const refreshAll = () => {
    refreshQueue();
    refreshStats();
  };

  const displayName =
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "Teknisi";
  const nimNidn =
    (user?.user_metadata?.nim_nidn as string | undefined) ||
    user?.email ||
    "-";
  const initials = getInitials(displayName);

  const stats = useMemo(
    () => ({
      all: reportStats?.total ?? 0,
      pending: reportStats?.pending ?? 0,
      in_progress: reportStats?.in_progress ?? 0,
      resolved: reportStats?.resolved ?? 0,
      rejected: reportStats?.rejected ?? 0,
    }),
    [reportStats]
  );

  const displayError = reportsError || statsError;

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

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refreshAll}
            tintColor={theme.primary}
          />
        }
        onScroll={({ nativeEvent }) => {
          const { layoutMeasurement, contentOffset, contentSize } =
            nativeEvent;
          if (
            layoutMeasurement.height + contentOffset.y >=
            contentSize.height - 240
          ) {
            loadMore();
          }
        }}
        scrollEventThrottle={200}
      >
        {/* ===== HEADER TEKNISI ===== */}
        <View style={styles.header}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Text
              style={{ flex: 1, color: theme.textMuted, fontSize: 14 }}
              numberOfLines={1}
            >
              Halo, Selamat {getGreeting()}
            </Text>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Pressable
                onPress={toggleTheme}
                accessibilityLabel="Ganti tema terang / gelap"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: isDark
                    ? "rgba(255, 255, 255, 0.15)"
                    : "rgba(255, 255, 255, 0.2)",
                  borderWidth: 1,
                  borderColor: isDark
                    ? "rgba(255, 255, 255, 0.2)"
                    : "rgba(255, 255, 255, 0.3)",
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

              <Pressable
                onPress={handleSignOutPress}
                disabled={isSigningOut}
                accessibilityLabel="Keluar akun"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: "rgba(239, 68, 68, 0.25)",
                  borderWidth: 1,
                  borderColor: "rgba(239, 68, 68, 0.45)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {isSigningOut ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Ionicons name="log-out-outline" size={18} color="#ffffff" />
                )}
              </Pressable>

              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: theme.primary,
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: 2,
                  borderColor: "rgba(255, 255, 255, 0.2)",
                }}
              >
                <Text
                  style={{
                    color: "#ffffff",
                    fontSize: 16,
                    fontWeight: "bold",
                  }}
                >
                  {initials}
                </Text>
              </View>
            </View>
          </View>

          <View style={{ marginTop: 10 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                marginBottom: 4,
              }}
            >
              <Ionicons name="build-outline" size={14} color="#93c5fd" />
              <Text
                style={{
                  color: "#93c5fd",
                  fontSize: 12,
                  fontWeight: "700",
                  letterSpacing: 0.4,
                }}
              >
                PANEL TEKNISI FASILITAS
              </Text>
            </View>
            <Text
              style={[styles.headerTitle, { fontSize: 22 }]}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {displayName}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              Teknisi · {nimNidn}
            </Text>
          </View>

          {/* ===== STATISTIK ANTREAN ===== */}
          <View style={styles.statsRow}>
            {[
              {
                label: "Menunggu",
                value: stats.pending,
                color: theme.warning,
              },
              {
                label: "Diproses",
                value: stats.in_progress,
                color: theme.primary,
              },
              {
                label: "Selesai",
                value: stats.resolved,
                color: theme.success,
              },
            ].map((stat) => (
              <View
                style={[styles.statCard, { backgroundColor: stat.color }]}
                key={stat.label}
              >
                <Text style={styles.statNumber}>
                  {formatCompactCount(stat.value)}
                </Text>
                <Text style={styles.statLabel}>{stat.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* ===== DAFTAR ANTREAN LAPORAN ===== */}
        <View style={{ paddingHorizontal: 20 }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Text style={styles.sectionTitle}>Antrean Laporan Masuk</Text>
            <Pressable
              onPress={refreshAll}
              disabled={isLoadingReports || isRefreshing}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                marginTop: 24,
              }}
            >
              <Ionicons
                name="refresh-outline"
                size={15}
                color={theme.primary}
              />
              <Text
                style={{
                  color: theme.primary,
                  fontSize: 13,
                  fontWeight: "600",
                }}
              >
                Muat Ulang
              </Text>
            </Pressable>
          </View>

          <Text
            style={{
              fontSize: 12,
              color: theme.textSecondary,
              marginBottom: 2,
            }}
          >
            {total != null
              ? `${reports.length} dari ${total} laporan`
              : `${reports.length} laporan dimuat`}
          </Text>

          {/* Filter Status */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingVertical: 12 }}
          >
            {STATUS_FILTERS.map((filter) => {
              const isSelected = selectedFilter === filter.value;
              const count = stats[filter.value];
              return (
                <Pressable
                  key={filter.value}
                  onPress={() => setSelectedFilter(filter.value)}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 20,
                    backgroundColor: isSelected ? theme.primary : theme.card,
                    borderWidth: 1,
                    borderColor: isSelected ? theme.primary : theme.border,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "600",
                      color: isSelected ? "#ffffff" : theme.text,
                    }}
                  >
                    {filter.label}
                  </Text>
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "700",
                      color: isSelected ? "#dbeafe" : theme.textSecondary,
                    }}
                  >
                    ({formatCompactCount(count)})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {isLoadingReports && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingVertical: 8,
                gap: 8,
              }}
            >
              <ActivityIndicator size="small" color={theme.primary} />
              <Text style={{ fontSize: 12, color: theme.textSecondary }}>
                Menyinkronkan antrean laporan dari Supabase...
              </Text>
            </View>
          )}

          {displayError && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginVertical: 8,
                padding: 12,
                borderRadius: 12,
                backgroundColor: theme.card,
                borderWidth: 1,
                borderColor: theme.border,
                gap: 10,
              }}
            >
              <Text style={{ flex: 1, fontSize: 12, color: theme.dangerText }}>
                {displayError}
              </Text>
              <Pressable onPress={refreshAll}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "600",
                    color: theme.primary,
                  }}
                >
                  Coba lagi
                </Text>
              </Pressable>
            </View>
          )}

          {offlineNotice && !displayError && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                marginVertical: 8,
                padding: 10,
                borderRadius: 12,
                backgroundColor: theme.infoBg,
              }}
            >
              <Ionicons
                name="cloud-offline-outline"
                size={15}
                color={theme.infoText}
              />
              <Text style={{ flex: 1, fontSize: 12, color: theme.infoText }}>
                {offlineNotice}
              </Text>
            </View>
          )}

          {reports.map((item) => (
            <TechnicianReportCard key={item.id} item={item} />
          ))}

          {isLoadingMore && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                paddingVertical: 16,
              }}
            >
              <ActivityIndicator size="small" color={theme.primary} />
              <Text style={{ fontSize: 12, color: theme.textSecondary }}>
                Memuat laporan berikutnya...
              </Text>
            </View>
          )}

          {!isLoadingMore && hasMore && (
            <Pressable
              onPress={loadMore}
              disabled={!isOnline}
              accessibilityRole="button"
              accessibilityState={{ disabled: !isOnline }}
              style={{
                minHeight: 44,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: theme.border,
                alignItems: "center",
                justifyContent: "center",
                marginTop: 8,
                opacity: isOnline ? 1 : 0.6,
              }}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "600",
                  color: theme.primary,
                }}
              >
                {isOnline ? "Muat lebih banyak" : "Butuh internet untuk memuat lagi"}
              </Text>
            </Pressable>
          )}

          {!isLoadingMore &&
            !hasMore &&
            reports.length > 0 &&
            !(fromCache && offlineNotice) && (
              <Text
                style={{
                  textAlign: "center",
                  fontSize: 12,
                  color: theme.textSecondary,
                  paddingVertical: 16,
                }}
              >
                {fromCache
                  ? offlineNotice || "Menampilkan data tersimpan."
                  : "Semua laporan sudah dimuat"}
              </Text>
            )}

          {!isLoadingReports && !displayError && reports.length === 0 && (
            <View
              style={[styles.card, { alignItems: "center", paddingVertical: 28 }]}
            >
              <Ionicons
                name="checkmark-done-circle-outline"
                size={40}
                color={theme.textSecondary}
              />
              <Text
                style={{
                  color: theme.text,
                  fontWeight: "600",
                  marginTop: 10,
                  fontSize: 14,
                }}
              >
                {selectedFilter === "all"
                  ? "Belum ada laporan masuk"
                  : "Tidak ada laporan di kategori ini"}
              </Text>
              <Text
                style={{
                  color: theme.textSecondary,
                  fontSize: 12,
                  textAlign: "center",
                  marginTop: 4,
                }}
              >
                Tarik ke bawah untuk memeriksa laporan kerusakan terbaru dari
                pelapor.
              </Text>
            </View>
          )}
        </View>

        {/* Footer */}
        <View style={{ alignItems: "center", paddingVertical: 24 }}>
          <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
            SiLapor Mobile v1.0 · Panel Teknisi
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>
            {user?.email || "Sistem Pelaporan Fasilitas Kampus UMM"}
          </Text>
          <Pressable
            onPress={() => router.push("/tentang" as any)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              marginTop: 8,
            }}
          >
            <Ionicons
              name="information-circle-outline"
              size={14}
              color={theme.primary}
            />
            <Text
              style={{
                fontSize: 12,
                color: theme.primary,
                fontWeight: "600",
              }}
            >
              Tentang SiLapor
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}