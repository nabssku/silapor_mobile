// =============================================
// KATEGORI & LOKASI — CRUD master data (Role: admin)
// Satu layar dengan dua tab: Kategori Kerusakan & Lokasi Kampus.
// =============================================

import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useTheme } from "../../../context/ThemeContext";
import { useCatalog } from "../../../context/CatalogContext";
import { useAuth } from "../../../context/AuthContext";
import { useNetwork } from "../../../context/NetworkContext";
import { Category, Location } from "../../../types";
import {
  createCategory,
  createLocation,
  deleteCategory,
  deleteLocation,
  fetchCategoryReportCounts,
  fetchLocationReportCounts,
  updateCategory,
  updateLocation,
} from "../../../functions";

type CatalogTab = "category" | "location";
type CatalogItem = Category | Location;

interface EditorState {
  tab: CatalogTab;
  id: number | null;
  name: string;
  description: string;
}

interface DeleteTarget {
  tab: CatalogTab;
  item: CatalogItem;
}

const TAB_LABEL: Record<CatalogTab, { singular: string; plural: string }> = {
  category: { singular: "Kategori", plural: "Kategori" },
  location: { singular: "Lokasi", plural: "Lokasi" },
};

export default function KategoriLokasiScreen() {
  const router = useRouter();
  const { theme, styles } = useTheme();
  const { user } = useAuth();
  const { isOnline } = useNetwork();
  const { categories, locations, isLoading, error, refreshCatalog } =
    useCatalog();
  const userId = user?.id ?? null;

  const showOfflineActionMessage = (action: string): void => {
    const message = `Butuh koneksi internet untuk ${action} data kategori & lokasi.`;
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && typeof window.alert === "function") {
        window.alert(message);
      }
    } else {
      Alert.alert("Butuh Koneksi Internet", message);
    }
  };

  const [categoryUsage, setCategoryUsage] = useState<Record<number, number>>(
    {}
  );
  const [locationUsage, setLocationUsage] = useState<Record<number, number>>(
    {}
  );
  const [isLoadingUsage, setIsLoadingUsage] = useState(false);
  const [hasLoadedUsage, setHasLoadedUsage] = useState(false);
  const [usageError, setUsageError] = useState<string | null>(null);

  const [tab, setTab] = useState<CatalogTab>("category");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const items: CatalogItem[] = tab === "category" ? categories : locations;
  const labels = TAB_LABEL[tab];

  // Jumlah pemakaian dihitung di database (akurat untuk data laporan besar)
  const refreshUsage = useCallback(async () => {
    setIsLoadingUsage(true);
    setUsageError(null);
    try {
      const [nextCategoryUsage, nextLocationUsage] = await Promise.all([
        fetchCategoryReportCounts(userId),
        fetchLocationReportCounts(userId),
      ]);
      setCategoryUsage(nextCategoryUsage);
      setLocationUsage(nextLocationUsage);
      setHasLoadedUsage(true);
    } catch (err) {
      setUsageError(
        err instanceof Error
          ? err.message
          : "Gagal memuat jumlah pemakaian kategori & lokasi."
      );
    } finally {
      setIsLoadingUsage(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      refreshUsage();
    }, [refreshUsage])
  );

  useEffect(() => {
    if (isOnline && userId) {
      refreshUsage();
    }
  }, [isOnline, userId, refreshUsage]);

  const refreshAll = () => {
    refreshCatalog();
    refreshUsage();
  };

  const usageOf = (targetTab: CatalogTab, id: number) =>
    (targetTab === "category" ? categoryUsage : locationUsage)[id] ?? 0;

  const selectTab = (nextTab: CatalogTab) => {
    if (nextTab === tab) return;
    setTab(nextTab);
    setNotice(null);
  };

  const openCreate = () => {
    if (!isOnline) {
      showOfflineActionMessage("menambah");
      return;
    }
    setFormError(null);
    setNotice(null);
    setEditor({ tab, id: null, name: "", description: "" });
  };

  const openEdit = (item: CatalogItem) => {
    if (!isOnline) {
      showOfflineActionMessage("mengubah");
      return;
    }
    setFormError(null);
    setNotice(null);
    setEditor({
      tab,
      id: item.id,
      name: item.name,
      description: item.description ?? "",
    });
  };

  const closeEditor = () => {
    if (!isSaving) setEditor(null);
  };

  const handleSave = async () => {
    if (!editor || isSaving) return;
    if (!isOnline) {
      setFormError("Butuh koneksi internet untuk menyimpan perubahan.");
      return;
    }
    const name = editor.name.trim();
    const editorLabel = TAB_LABEL[editor.tab].singular;
    if (!name) {
      setFormError(`Nama ${editorLabel.toLowerCase()} wajib diisi.`);
      return;
    }

    setIsSaving(true);
    setFormError(null);
    try {
      const payload = { name, description: editor.description };
      if (editor.tab === "category") {
        if (editor.id === null) await createCategory(payload);
        else await updateCategory(editor.id, payload);
      } else {
        if (editor.id === null) await createLocation(payload);
        else await updateLocation(editor.id, payload);
      }
      await Promise.all([refreshCatalog(), refreshUsage()]);
      setNotice(
        `${editorLabel} "${name}" berhasil ${
          editor.id === null ? "ditambahkan" : "diperbarui"
        }.`
      );
      setEditor(null);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : `Gagal menyimpan ${editorLabel.toLowerCase()}.`
      );
    } finally {
      setIsSaving(false);
    }
  };

  const openDelete = (item: CatalogItem) => {
    if (!isOnline) {
      showOfflineActionMessage("menghapus");
      return;
    }
    setDeleteError(null);
    setNotice(null);
    setDeleteTarget({ tab, item });
  };

  const closeDelete = () => {
    if (!isDeleting) setDeleteTarget(null);
  };

  const handleDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    if (!isOnline) {
      setDeleteError("Butuh koneksi internet untuk menghapus data.");
      return;
    }
    if (usageOf(deleteTarget.tab, deleteTarget.item.id) > 0) return;

    setIsDeleting(true);
    setDeleteError(null);
    try {
      if (deleteTarget.tab === "category") {
        await deleteCategory(deleteTarget.item.id);
      } else {
        await deleteLocation(deleteTarget.item.id);
      }
      await Promise.all([refreshCatalog(), refreshUsage()]);
      setNotice(
        `${TAB_LABEL[deleteTarget.tab].singular} "${deleteTarget.item.name}" berhasil dihapus.`
      );
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : `Gagal menghapus ${TAB_LABEL[deleteTarget.tab].singular.toLowerCase()}.`
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const renderItem = ({ item }: { item: CatalogItem }) => {
    const usage = usageOf(tab, item.id);
    return (
      <View style={[styles.card, { marginHorizontal: 20 }]}>
        <Text style={styles.cardTitle}>{item.name}</Text>
        {item.description ? (
          <Text style={styles.cardDescription}>{item.description}</Text>
        ) : null}

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginTop: 12,
            gap: 10,
          }}
        >
          <Text style={{ flex: 1, fontSize: 12, color: theme.textSecondary }}>
            {!hasLoadedUsage
              ? "Memuat pemakaian laporan..."
              : usage > 0
                ? `Dipakai ${usage} laporan`
                : "Belum dipakai laporan"}
          </Text>
          <Pressable
            onPress={() => openEdit(item)}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${labels.singular.toLowerCase()} ${item.name}`}
            style={{
              minHeight: 44,
              minWidth: 44,
              paddingHorizontal: 12,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: theme.border,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <Ionicons name="create-outline" size={16} color={theme.text} />
            <Text
              style={{ fontSize: 13, fontWeight: "600", color: theme.text }}
            >
              Edit
            </Text>
          </Pressable>
          <Pressable
            onPress={() => openDelete(item)}
            accessibilityRole="button"
            accessibilityLabel={`Hapus ${labels.singular.toLowerCase()} ${item.name}`}
            style={{
              minHeight: 44,
              minWidth: 44,
              paddingHorizontal: 12,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: theme.border,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <Ionicons name="trash-outline" size={16} color={theme.dangerText} />
            <Text
              style={{
                fontSize: 13,
                fontWeight: "600",
                color: theme.dangerText,
              }}
            >
              Hapus
            </Text>
          </Pressable>
        </View>
      </View>
    );
  };

  const editorLabel = editor ? TAB_LABEL[editor.tab].singular : "Kategori";
  const deleteLabel = deleteTarget
    ? TAB_LABEL[deleteTarget.tab].singular
    : "Kategori";
  const deleteUsage = deleteTarget
    ? usageOf(deleteTarget.tab, deleteTarget.item.id)
    : 0;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Pressable
            onPress={() =>
              router.canGoBack()
                ? router.back()
                : router.replace("/admin" as any)
            }
            accessibilityRole="button"
            accessibilityLabel="Kembali"
            style={{ width: 44, height: 44, justifyContent: "center" }}
          >
            <Ionicons name="arrow-back" size={24} color="#ffffff" />
          </Pressable>
          <Text style={[styles.headerTitle, { flex: 1, fontSize: 20 }]}>
            Kategori & Lokasi
          </Text>
        </View>
        <Text style={styles.headerSubtitle}>
          Kelola pilihan kategori kerusakan dan lokasi kampus
        </Text>
      </View>

      <View
        style={{
          flexDirection: "row",
          gap: 8,
          paddingHorizontal: 20,
          paddingTop: 16,
        }}
      >
        {(["category", "location"] as CatalogTab[]).map((itemTab) => {
          const selected = tab === itemTab;
          const count =
            itemTab === "category" ? categories.length : locations.length;
          return (
            <Pressable
              key={itemTab}
              onPress={() => selectTab(itemTab)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={{
                flex: 1,
                minHeight: 46,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: selected ? theme.primaryDark : theme.border,
                backgroundColor: selected ? theme.primaryDark : theme.card,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: "700",
                  color: selected ? "#ffffff" : theme.text,
                }}
              >
                {TAB_LABEL[itemTab].plural} ({count})
              </Text>
            </Pressable>
          );
        })}
      </View>

      {notice && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            marginHorizontal: 20,
            marginTop: 12,
            padding: 12,
            borderRadius: 12,
            backgroundColor: theme.successBg,
          }}
        >
          <Ionicons
            name="checkmark-circle"
            size={18}
            color={theme.successText}
          />
          <Text
            style={{ flex: 1, fontSize: 13, color: theme.successText }}
          >
            {notice}
          </Text>
          <Pressable
            onPress={() => setNotice(null)}
            accessibilityRole="button"
            accessibilityLabel="Tutup pesan"
            style={{
              width: 32,
              height: 32,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="close" size={18} color={theme.successText} />
          </Pressable>
        </View>
      )}

      {(error || usageError) && (
        <View
          style={[
            styles.card,
            {
              marginHorizontal: 20,
              marginTop: 12,
              marginBottom: 0,
              backgroundColor: theme.dangerBg,
            },
          ]}
        >
          <Text style={{ fontSize: 13, color: theme.dangerText }}>
            {error || usageError}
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
        data={items}
        renderItem={renderItem}
        keyExtractor={(item) => item.id.toString()}
        refreshing={isLoading || isLoadingUsage}
        onRefresh={refreshAll}
        contentContainerStyle={{ paddingTop: 12, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <Pressable
            onPress={openCreate}
            accessibilityRole="button"
            accessibilityLabel={`Tambah ${labels.singular.toLowerCase()}`}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              minHeight: 48,
              marginHorizontal: 20,
              marginBottom: 12,
              borderRadius: 12,
              backgroundColor: theme.primary,
            }}
          >
            <Ionicons name="add" size={20} color="#ffffff" />
            <Text
              style={{ fontSize: 14, fontWeight: "700", color: "#ffffff" }}
            >
              Tambah {labels.singular}
            </Text>
          </Pressable>
        }
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator
              size="large"
              color={theme.primary}
              style={{ marginTop: 40 }}
            />
          ) : error || usageError ? undefined : (
            <Text style={[styles.emptyText, { paddingHorizontal: 20 }]}>
              Belum ada {labels.singular.toLowerCase()}. Tekan tombol Tambah{" "}
              {labels.singular} untuk membuatnya.
            </Text>
          )
        }
      />

      <Modal
        visible={editor !== null}
        transparent
        animationType="fade"
        onRequestClose={closeEditor}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{
            flex: 1,
            justifyContent: "center",
            padding: 20,
            backgroundColor: "rgba(0, 0, 0, 0.6)",
          }}
        >
          <View
            style={[
              styles.card,
              { width: "100%", maxWidth: 440, alignSelf: "center" },
            ]}
          >
            <Text style={[styles.cardTitle, { fontSize: 18 }]}>
              {editor?.id === null ? "Tambah" : "Edit"} {editorLabel}
            </Text>

            <Text
              style={{
                fontSize: 13,
                fontWeight: "600",
                color: theme.text,
                marginBottom: 6,
              }}
            >
              Nama {editorLabel.toLowerCase()} *
            </Text>
            <TextInput
              value={editor?.name ?? ""}
              onChangeText={(value) =>
                setEditor((prev) => (prev ? { ...prev, name: value } : prev))
              }
              placeholder={`Contoh: ${
                editor?.tab === "location" ? "GKB 5" : "Kelistrikan"
              }`}
              placeholderTextColor={theme.textMuted}
              accessibilityLabel={`Nama ${editorLabel.toLowerCase()}`}
              editable={!isSaving}
              maxLength={60}
              style={{
                backgroundColor: theme.inputBg,
                borderWidth: 1,
                borderColor: theme.border,
                borderRadius: 12,
                padding: 12,
                fontSize: 14,
                color: theme.text,
                marginBottom: 14,
              }}
            />

            <Text
              style={{
                fontSize: 13,
                fontWeight: "600",
                color: theme.text,
                marginBottom: 6,
              }}
            >
              Deskripsi (opsional)
            </Text>
            <TextInput
              value={editor?.description ?? ""}
              onChangeText={(value) =>
                setEditor((prev) =>
                  prev ? { ...prev, description: value } : prev
                )
              }
              placeholder="Keterangan singkat"
              placeholderTextColor={theme.textMuted}
              accessibilityLabel={`Deskripsi ${editorLabel.toLowerCase()}`}
              editable={!isSaving}
              multiline
              maxLength={200}
              style={{
                minHeight: 84,
                textAlignVertical: "top",
                backgroundColor: theme.inputBg,
                borderWidth: 1,
                borderColor: theme.border,
                borderRadius: 12,
                padding: 12,
                fontSize: 14,
                color: theme.text,
                marginBottom: 14,
              }}
            />

            {formError && (
              <Text
                style={{
                  fontSize: 13,
                  color: theme.dangerText,
                  marginBottom: 12,
                }}
              >
                {formError}
              </Text>
            )}

            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable
                onPress={closeEditor}
                disabled={isSaving}
                accessibilityRole="button"
                style={{
                  flex: 1,
                  minHeight: 48,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: theme.border,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontWeight: "600", color: theme.text }}>
                  Batal
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSave}
                disabled={isSaving}
                accessibilityRole="button"
                style={{
                  flex: 1,
                  minHeight: 48,
                  borderRadius: 12,
                  backgroundColor: theme.primaryDark,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: isSaving ? 0.75 : 1,
                }}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={{ fontWeight: "700", color: "#ffffff" }}>
                    Simpan
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={deleteTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={closeDelete}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            padding: 20,
            backgroundColor: "rgba(0, 0, 0, 0.6)",
          }}
        >
          <View
            style={[
              styles.card,
              { width: "100%", maxWidth: 440, alignSelf: "center" },
            ]}
          >
            <Text style={[styles.cardTitle, { fontSize: 18 }]}>
              Hapus {deleteLabel.toLowerCase()}{" "}
              {deleteTarget ? `"${deleteTarget.item.name}"` : ""}?
            </Text>
            {deleteUsage > 0 ? (
              <View
                style={{
                  padding: 10,
                  borderRadius: 10,
                  backgroundColor: theme.dangerBg,
                  marginBottom: 14,
                }}
              >
                <Text style={{ fontSize: 13, color: theme.dangerText }}>
                  {deleteLabel} ini masih dipakai oleh {deleteUsage} laporan,
                  jadi tidak dapat dihapus. Selesaikan atau hapus laporan
                  tersebut terlebih dahulu.
                </Text>
              </View>
            ) : (
              <Text style={[styles.cardDescription, { marginBottom: 14 }]}>
                Data akan dihapus permanen dan tidak dapat dikembalikan.
              </Text>
            )}

            {deleteError && (
              <Text
                style={{
                  fontSize: 13,
                  color: theme.dangerText,
                  marginBottom: 12,
                }}
              >
                {deleteError}
              </Text>
            )}

            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable
                onPress={closeDelete}
                disabled={isDeleting}
                accessibilityRole="button"
                style={{
                  flex: 1,
                  minHeight: 48,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: theme.border,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontWeight: "600", color: theme.text }}>
                  Batal
                </Text>
              </Pressable>
              <Pressable
                onPress={handleDelete}
                disabled={isDeleting || deleteUsage > 0}
                accessibilityRole="button"
                style={{
                  flex: 1,
                  minHeight: 48,
                  borderRadius: 12,
                  backgroundColor: "#b91c1c",
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: isDeleting || deleteUsage > 0 ? 0.5 : 1,
                }}
              >
                {isDeleting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={{ fontWeight: "700", color: "#ffffff" }}>
                    Hapus
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
