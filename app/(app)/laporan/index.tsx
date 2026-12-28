// =============================================
// HALAMAN DAFTAR SEMUA LAPORAN (Cloud Sync + Pull-to-Refresh + Filter)
// =============================================

import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { useTheme } from "../../../context/ThemeContext";
import { useReports } from "../../../context/ReportContext";
import {
  PaginatedReportFilter,
  usePaginatedReports,
} from "../../../hooks/usePaginatedReports";

import { Report, ReportStatus } from "../../../types";
import {
  getStatusLabel,
  getStatusColor,
  getPriorityColor,
  generateReportCode,
  waktuRelatif,
} from "../../../functions";

const filterTabs: {
  id: number;
  label: string;
  value: ReportStatus | "semua" | "aktif";
}[] = [
  { id: 0, label: "Semua", value: "semua" },
  { id: 1, label: "Aktif", value: "aktif" },
  { id: 2, label: "Selesai", value: "resolved" },
  { id: 3, label: "Ditolak", value: "rejected" },
];

export default function LaporanScreen() {
  const router = useRouter();
  const { theme, styles } = useTheme();
  const { categoryId } = useLocalSearchParams<{ categoryId?: string }>();
  const { pendingReports, findPendingReport } = useReports();
  const [activeFilter, setActiveFilter] = useState<
    ReportStatus | "semua" | "aktif"
  >("semua");

  const filter = useMemo<PaginatedReportFilter>(
    () => ({
      statuses:
        activeFilter === "semua"
          ? null
          : activeFilter === "aktif"
            ? ["pending", "in_progress"]
            : [activeFilter],
      categoryId: categoryId ? Number(categoryId) || null : null,
    }),
    [activeFilter, categoryId]
  );

  const {
    reports,
    total,
    isLoading,
    isRefreshing,
    isLoadingMore,
    hasMore,
    error,
    fromCache,
    offlineNotice,
    refresh,
    loadMore,
  } = usePaginatedReports({ filter, pageSize: 25 });

  const mergedReports = useMemo(() => {
    const parsedCategoryId = filter.categoryId ?? null;
    const includePending =
      activeFilter === "semua" ||
      activeFilter === "aktif" ||
      activeFilter === "pending";
    const localDrafts = includePending
      ? [...pendingReports]
          .reverse()
          .filter(
            (item) =>
              parsedCategoryId === null ||
              item.category?.id === parsedCategoryId
          )
      : [];
    const seen = new Set(localDrafts.map((item) => item.id));
    return [...localDrafts, ...reports.filter((item) => !seen.has(item.id))];
  }, [pendingReports, reports, activeFilter, filter.categoryId]);

  const renderReportItem = ({ item }: { item: Report }) => {
    const statusColor = getStatusColor(item.status);
    const priorityColor = getPriorityColor(item.priority);
    const isLocalDraft = item.id.startsWith("temp-");
    const pendingInfo = isLocalDraft ? findPendingReport(item.id) : undefined;
    const isFailed = pendingInfo?.status === "failed";
    const statusBadgeBg = isLocalDraft
      ? isFailed
        ? theme.dangerBg
        : theme.warningBg
      : statusColor.bg;
    const statusBadgeText = isLocalDraft
      ? isFailed
        ? theme.dangerText
        : theme.warningText
      : statusColor.text;
    const statusBadgeLabel = isLocalDraft
      ? isFailed
        ? "Gagal Sinkronisasi"
        : "Menunggu Sinkronisasi"
      : getStatusLabel(item.status);

    return (
      <Pressable
        onPress={() => router.push(`/detail/${item.id}`)}
        style={[styles.card, { marginHorizontal: 20 }]}
      >
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            marginBottom: 8,
          }}
        >
          <Text
            style={{ fontSize: 12, fontWeight: "600", color: theme.primary }}
          >
            {generateReportCode(item.id.slice(0, 8))}
          </Text>
          <View style={{ flexDirection: "row", gap: 6 }}>
            <View
              style={[styles.badge, { backgroundColor: priorityColor.bg }]}
            >
              <Text style={[styles.badgeText, { color: priorityColor.text }]}>
                {item.priority.charAt(0).toUpperCase() + item.priority.slice(1)}
              </Text>
            </View>
            <View
              style={[styles.badge, { backgroundColor: statusBadgeBg }]}
            >
              <Text
                style={[styles.badgeText, { color: statusBadgeText }]}
              >
                {statusBadgeLabel}
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.cardTitle}>{item.title}</Text>
        <Text
          style={[styles.cardDescription, { marginTop: 4 }]}
          numberOfLines={2}
        >
          {item.description}
        </Text>

        <View style={{ flexDirection: "row", marginTop: 10, gap: 16 }}>
          {item.category && (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Ionicons
                name="pricetag-outline"
                size={13}
                color={theme.textSecondary}
              />
              <Text
                style={{
                  fontSize: 12,
                  color: theme.textSecondary,
                  marginLeft: 4,
                }}
              >
                {item.category.name}
              </Text>
            </View>
          )}
          {item.location && (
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
                  marginLeft: 4,
                }}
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
                marginLeft: 4,
              }}
            >
              {waktuRelatif(item.createdAt)}
            </Text>
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Pressable onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#ffffff" />
          </Pressable>
          <Text style={[styles.headerTitle, { marginLeft: 16, fontSize: 20 }]}>
            Semua Laporan
          </Text>
        </View>
        <Text style={styles.headerSubtitle}>
          {total != null
            ? `${total} laporan ditemukan`
            : isLoading
              ? "Memuat laporan..."
              : `${reports.length} laporan dimuat`}
        </Text>
      </View>

      {/* Filter Tabs */}
      <View
        style={{
          flexDirection: "row",
          paddingHorizontal: 20,
          paddingVertical: 12,
          gap: 8,
        }}
      >
        {filterTabs.map((tab) => (
          <Pressable
            key={tab.id}
            onPress={() => setActiveFilter(tab.value)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 20,
              backgroundColor:
                activeFilter === tab.value ? theme.primary : theme.card,
              borderWidth: 1,
              borderColor:
                activeFilter === tab.value ? theme.primary : theme.border,
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: "600",
                color:
                  activeFilter === tab.value
                    ? "#ffffff"
                    : theme.textSecondary,
              }}
            >
              {tab.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {isLoading && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 20,
            paddingBottom: 8,
            gap: 8,
          }}
        >
          <ActivityIndicator size="small" color={theme.primary} />
          <Text style={{ fontSize: 12, color: theme.textSecondary }}>
            Memuat laporan dari Supabase...
          </Text>
        </View>
      )}

      {error && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginHorizontal: 20,
            marginBottom: 8,
            padding: 12,
            borderRadius: 12,
            backgroundColor: theme.card,
            borderWidth: 1,
            borderColor: theme.border,
            gap: 10,
          }}
        >
          <Text style={{ flex: 1, fontSize: 12, color: theme.dangerText }}>
            {error}
          </Text>
          <Pressable onPress={refresh}>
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

      {offlineNotice && !error && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            marginHorizontal: 20,
            marginBottom: 8,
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

      <FlatList
        data={mergedReports}
        renderItem={renderReportItem}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 30 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refresh}
            tintColor={theme.primary}
          />
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          isLoadingMore ? (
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
          ) : fromCache && offlineNotice ? (
            <Text
              style={{
                textAlign: "center",
                fontSize: 12,
                color: theme.textSecondary,
                paddingVertical: 16,
                paddingHorizontal: 20,
              }}
            >
              {offlineNotice}
            </Text>
          ) : !error && mergedReports.length > 0 && !hasMore ? (
            <Text
              style={{
                textAlign: "center",
                fontSize: 12,
                color: theme.textSecondary,
                paddingVertical: 16,
              }}
            >
              Semua laporan sudah dimuat
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator
              size="large"
              color={theme.primary}
              style={{ marginTop: 40 }}
            />
          ) : error ? undefined : (
            <Text style={styles.emptyText}>
              Tidak ada laporan dengan status ini
            </Text>
          )
        }
      />
    </View>
  );
}
