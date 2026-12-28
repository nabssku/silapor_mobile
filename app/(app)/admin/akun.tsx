// =============================================
// KELOLA AKUN — Cari, tangguhkan, & aktifkan akun pelapor / teknisi (Role: admin)
// =============================================

import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useTheme } from "../../../context/ThemeContext";
import { useNetwork } from "../../../context/NetworkContext";
import { UserProfile, UserRole } from "../../../types";
import {
  fetchAccounts,
  formatTanggal,
  setAccountSuspended,
} from "../../../functions";

type AccountFilter = "semua" | "pelapor" | "teknisi" | "ditangguhkan";

const FILTERS: { value: AccountFilter; label: string }[] = [
  { value: "semua", label: "Semua" },
  { value: "pelapor", label: "Pelapor" },
  { value: "teknisi", label: "Teknisi" },
  { value: "ditangguhkan", label: "Ditangguhkan" },
];

const ROLE_LABEL: Record<UserRole, string> = {
  mahasiswa: "Mahasiswa",
  dosen: "Dosen",
  teknisi: "Teknisi",
  admin: "Admin",
};

const matchesFilter = (item: UserProfile, filter: AccountFilter): boolean => {
  if (filter === "pelapor")
    return item.role === "mahasiswa" || item.role === "dosen";
  if (filter === "teknisi") return item.role === "teknisi";
  if (filter === "ditangguhkan") return item.is_suspended;
  return true;
};

export default function AccountsScreen() {
  const router = useRouter();
  const { theme, styles } = useTheme();
  const { isOnline } = useNetwork();

  const [accounts, setAccounts] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<AccountFilter>("semua");
  const [query, setQuery] = useState("");

  const [target, setTarget] = useState<UserProfile | null>(null);
  const [reason, setReason] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const loadAccounts = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setAccounts(await fetchAccounts());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat akun.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAccounts();
    }, [loadAccounts])
  );

  const visibleAccounts = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return accounts.filter(
      (item) =>
        matchesFilter(item, filter) &&
        [item.full_name, item.email, item.nim_nidn].some((value) =>
          (value ?? "").toLowerCase().includes(keyword)
        )
    );
  }, [accounts, filter, query]);

  const openConfirmation = (item: UserProfile) => {
    if (!isOnline) {
      setError("Butuh koneksi internet untuk mengubah status akun.");
      return;
    }
    setReason("");
    setSaveError(null);
    setTarget(item);
  };

  const closeConfirmation = () => {
    if (!isSaving) setTarget(null);
  };

  const handleConfirm = async () => {
    if (!target || isSaving) return;
    if (!isOnline) {
      setSaveError("Butuh koneksi internet untuk mengubah status akun.");
      return;
    }
    setIsSaving(true);
    setSaveError(null);
    try {
      const updated = await setAccountSuspended(
        target.id,
        !target.is_suspended,
        reason
      );
      setAccounts((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setTarget(null);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Gagal mengubah status akun."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const renderAccount = ({ item }: { item: UserProfile }) => (
    <View style={[styles.card, { marginHorizontal: 20 }]}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{item.full_name}</Text>
          <Text style={styles.cardDescription}>
            {ROLE_LABEL[item.role]}
            {item.nim_nidn ? ` · ${item.nim_nidn}` : ""}
          </Text>
          {item.email && (
            <Text style={styles.cardDescription}>{item.email}</Text>
          )}
        </View>
        {item.role !== "admin" && (
          <Pressable
            onPress={() => openConfirmation(item)}
            accessibilityRole="button"
            accessibilityLabel={`${item.is_suspended ? "Aktifkan" : "Tangguhkan"} akun ${item.full_name}`}
            style={{
              minHeight: 44,
              justifyContent: "center",
              paddingHorizontal: 12,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: theme.border,
            }}
          >
            <Text
              style={{
                fontSize: 13,
                fontWeight: "600",
                color: item.is_suspended ? theme.successText : theme.dangerText,
              }}
            >
              {item.is_suspended ? "Aktifkan" : "Tangguhkan"}
            </Text>
          </Pressable>
        )}
      </View>
      {item.is_suspended && (
        <View
          style={{
            marginTop: 12,
            padding: 10,
            borderRadius: 8,
            backgroundColor: theme.dangerBg,
          }}
        >
          <Text style={{ fontSize: 13, color: theme.dangerText }}>
            Ditangguhkan
            {item.suspended_at ? ` sejak ${formatTanggal(item.suspended_at)}` : ""}
            {item.suspended_reason ? `. Alasan: ${item.suspended_reason}` : ""}
          </Text>
        </View>
      )}
    </View>
  );

  const willSuspend = target ? !target.is_suspended : false;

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
            Kelola Akun
          </Text>
          <Pressable
            onPress={() => router.push("/admin/tambah-teknisi" as any)}
            accessibilityRole="button"
            accessibilityLabel="Tambah teknisi"
            style={{
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="person-add" size={22} color="#ffffff" />
          </Pressable>
        </View>
      </View>

      <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Cari nama, email, atau NIM/NIDN"
          placeholderTextColor={theme.textSecondary}
          accessibilityLabel="Cari akun"
          autoCapitalize="none"
          autoCorrect={false}
          style={{
            backgroundColor: theme.card,
            borderWidth: 1,
            borderColor: theme.border,
            borderRadius: 12,
            padding: 13,
            fontSize: 14,
            color: theme.text,
          }}
        />
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            gap: 8,
            paddingHorizontal: 20,
            paddingVertical: 12,
          }}
        >
          {FILTERS.map(({ value, label }) => {
            const isSelected = filter === value;
            const count = accounts.filter((a) => matchesFilter(a, value)).length;
            return (
              <Pressable
                key={value}
                onPress={() => setFilter(value)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                style={{
                  minHeight: 44,
                  justifyContent: "center",
                  paddingHorizontal: 14,
                  borderRadius: 22,
                  borderWidth: 1,
                  backgroundColor: isSelected ? theme.primaryDark : theme.card,
                  borderColor: isSelected ? theme.primaryDark : theme.border,
                }}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: isSelected ? "#ffffff" : theme.text,
                  }}
                >
                  {label} ({count})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {error && (
        <View
          style={[
            styles.card,
            { marginHorizontal: 20, backgroundColor: theme.dangerBg },
          ]}
        >
          <Text style={{ fontSize: 13, color: theme.dangerText }}>{error}</Text>
          <Pressable
            onPress={loadAccounts}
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
        data={visibleAccounts}
        renderItem={renderAccount}
        keyExtractor={(item) => item.id}
        refreshing={isLoading}
        onRefresh={loadAccounts}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 40 }}
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator
              size="large"
              color={theme.primary}
              style={{ marginTop: 40 }}
            />
          ) : error ? undefined : (
            <Text style={[styles.emptyText, { paddingHorizontal: 20 }]}>
              {query.trim()
                ? `Tidak ada akun yang cocok dengan "${query.trim()}".`
                : "Belum ada akun di daftar ini."}
            </Text>
          )
        }
      />

      <Modal
        visible={target !== null}
        transparent
        animationType="fade"
        onRequestClose={closeConfirmation}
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
              {willSuspend ? "Tangguhkan" : "Aktifkan"} {target?.full_name}?
            </Text>
            <Text style={[styles.cardDescription, { marginBottom: 16 }]}>
              {willSuspend
                ? "Akun ini tidak bisa masuk atau membuka laporan sampai diaktifkan kembali. Laporan yang sudah dibuat tetap tersimpan."
                : "Akun ini bisa masuk dan memakai SiLapor lagi."}
            </Text>

            {willSuspend && (
              <>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: theme.text,
                    marginBottom: 6,
                  }}
                >
                  Alasan (opsional, bisa terlihat oleh pemilik akun)
                </Text>
                <TextInput
                  value={reason}
                  onChangeText={setReason}
                  accessibilityLabel="Alasan penangguhan"
                  editable={!isSaving}
                  multiline
                  maxLength={200}
                  style={{
                    minHeight: 72,
                    textAlignVertical: "top",
                    backgroundColor: theme.inputBg,
                    borderWidth: 1,
                    borderColor: theme.border,
                    borderRadius: 12,
                    padding: 12,
                    fontSize: 14,
                    color: theme.text,
                    marginBottom: 16,
                  }}
                />
              </>
            )}

            {saveError && (
              <Text
                style={{
                  fontSize: 13,
                  color: theme.dangerText,
                  marginBottom: 12,
                }}
              >
                {saveError}
              </Text>
            )}

            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable
                onPress={closeConfirmation}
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
                onPress={handleConfirm}
                disabled={isSaving}
                accessibilityRole="button"
                style={{
                  flex: 1,
                  minHeight: 48,
                  borderRadius: 12,
                  backgroundColor: willSuspend ? "#b91c1c" : theme.primaryDark,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={{ fontWeight: "700", color: "#ffffff" }}>
                    {willSuspend ? "Tangguhkan" : "Aktifkan"}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
