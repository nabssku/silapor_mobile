// =============================================
// HALAMAN KATEGORI
// =============================================

import { ActivityIndicator, View, Text, FlatList, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTheme } from "../../context/ThemeContext";
import { useCatalog } from "../../context/CatalogContext";
import { useAuth } from "../../context/AuthContext";
import { useNetwork } from "../../context/NetworkContext";

import { Category } from "../../types";
import {
  fetchCategoryReportCounts,
  categoryColors,
  getCategoryIcon,
} from "../../functions";

export default function KategoriScreen() {
  const router = useRouter();
  const { theme, styles } = useTheme();
  const { user } = useAuth();
  const { isOnline } = useNetwork();
  const { categories, isLoading, error, refreshCatalog } = useCatalog();
  const userId = user?.id ?? null;

  const [counts, setCounts] = useState<Record<number, number> | null>(null);
  const [countsError, setCountsError] = useState<string | null>(null);
  const [isLoadingCounts, setIsLoadingCounts] = useState(false);

  const refreshCounts = useCallback(async () => {
    setIsLoadingCounts(true);
    setCountsError(null);
    try {
      setCounts(await fetchCategoryReportCounts(userId));
    } catch (err) {
      setCountsError(
        err instanceof Error
          ? err.message
          : "Gagal memuat jumlah laporan per kategori."
      );
    } finally {
      setIsLoadingCounts(false);
    }
  }, [userId]);

  // Segarkan hitungan saat halaman dibuka kembali (misal setelah membuat laporan)
  useFocusEffect(
    useCallback(() => {
      refreshCounts();
    }, [refreshCounts])
  );

  // Muat ulang hitungan saat koneksi kembali online
  useEffect(() => {
    if (isOnline && userId) {
      refreshCounts();
    }
  }, [isOnline, userId, refreshCounts]);

  const refreshAll = () => {
    refreshCatalog();
    refreshCounts();
  };

  const renderCategory = ({
    item,
    index,
  }: {
    item: Category;
    index: number;
  }) => {
    const color = categoryColors[index % categoryColors.length];
    const count = counts ? counts[item.id] ?? 0 : "–";

    return (
      <Pressable
        style={[
          styles.card,
          { flexDirection: "row", alignItems: "center", marginHorizontal: 20 },
        ]}
        onPress={() => {
          router.push({
            pathname: "/laporan",
            params: { categoryId: item.id.toString() },
          });
        }}
      >
        <View
          style={{
            width: 50,
            height: 50,
            borderRadius: 14,
            backgroundColor: color + "18",
            alignItems: "center",
            justifyContent: "center",
            marginRight: 14,
          }}
        >
          <Ionicons
            name={getCategoryIcon(item.name) as any}
            size={24}
            color={color}
          />
        </View>

        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{item.name}</Text>
          <Text style={styles.cardDescription}>{item.description}</Text>
        </View>

        <View
          style={{
            backgroundColor: color + "18",
            borderRadius: 10,
            paddingHorizontal: 10,
            paddingVertical: 4,
          }}
        >
          <Text style={{ color: color, fontWeight: "bold", fontSize: 13 }}>
            {count}
          </Text>
        </View>
      </Pressable>
    );
  };

  const displayError = error || countsError;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Pressable onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#ffffff" />
          </Pressable>
          <Text style={[styles.headerTitle, { marginLeft: 16, fontSize: 20 }]}>
            Kategori Kerusakan
          </Text>
        </View>
        <Text style={styles.headerSubtitle}>
          {isLoading && categories.length === 0
            ? "Memuat kategori..."
            : `${categories.length} kategori tersedia`}
        </Text>
      </View>

      {displayError && (
        <View
          style={[
            styles.card,
            {
              marginHorizontal: 20,
              marginTop: 16,
              marginBottom: 0,
              backgroundColor: theme.dangerBg,
            },
          ]}
        >
          <Text style={{ fontSize: 13, color: theme.dangerText }}>
            {displayError}
          </Text>
          <Pressable
            onPress={refreshAll}
            accessibilityRole="button"
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={{ fontWeight: "700", color: theme.dangerText }}>
              Coba lagi
            </Text>
          </Pressable>
        </View>
      )}

      <FlatList
        data={categories}
        renderItem={renderCategory}
        keyExtractor={(item) => item.id.toString()}
        refreshing={isLoading || isLoadingCounts}
        onRefresh={refreshAll}
        contentContainerStyle={{ paddingTop: 16, paddingBottom: 30 }}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator
              size="large"
              color={theme.primary}
              style={{ marginTop: 40 }}
            />
          ) : error ? undefined : (
            <Text style={[styles.emptyText, { paddingHorizontal: 20 }]}>
              Belum ada kategori kerusakan.
            </Text>
          )
        }
      />
    </View>
  );
}
