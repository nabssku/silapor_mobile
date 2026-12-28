// =============================================
// TAMBAH TEKNISI — Admin membuat akun teknisi baru (Role: admin)
// =============================================

import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTheme } from "../../../context/ThemeContext";
import { useNetwork } from "../../../context/NetworkContext";
import { createTechnicianAccount, NewTechnicianInput } from "../../../functions";

const EMPTY_FORM: NewTechnicianInput = {
  fullName: "",
  employeeId: "",
  email: "",
  password: "",
};

const FIELDS: {
  key: keyof NewTechnicianInput;
  label: string;
  props?: TextInputProps;
}[] = [
  {
    key: "fullName",
    label: "Nama lengkap",
    props: { autoCapitalize: "words" },
  },
  { key: "employeeId", label: "ID pegawai (opsional)" },
  {
    key: "email",
    label: "Email",
    props: { keyboardType: "email-address", autoComplete: "off" },
  },
  {
    key: "password",
    label: "Kata sandi awal (minimal 6 karakter)",
    props: { autoComplete: "new-password" },
  },
];

const validateForm = (form: NewTechnicianInput): string | null => {
  if (!form.fullName.trim()) return "Nama lengkap wajib diisi.";
  if (!/^\S+@\S+\.\S+$/.test(form.email.trim()))
    return "Format email tidak valid.";
  if (form.password.length < 6) return "Kata sandi minimal 6 karakter.";
  return null;
};

export default function AddTechnicianScreen() {
  const router = useRouter();
  const { theme, styles } = useTheme();
  const { isOnline } = useNetwork();

  const [form, setForm] = useState<NewTechnicianInput>(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  const handleSubmit = async () => {
    if (isSaving) return;
    if (!isOnline) {
      setMessage({
        type: "error",
        text: "Butuh koneksi internet untuk menambah akun teknisi.",
      });
      return;
    }
    const invalid = validateForm(form);
    if (invalid) {
      setMessage({ type: "error", text: invalid });
      return;
    }

    setIsSaving(true);
    setMessage(null);
    try {
      const created = await createTechnicianAccount(form);
      setForm(EMPTY_FORM);
      setMessage({
        type: "success",
        text: `Akun teknisi ${created.full_name} sudah dibuat. Berikan email dan kata sandi awalnya agar bisa masuk.`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Akun gagal dibuat.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const isError = message?.type === "error";

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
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
          <Text style={[styles.headerTitle, { fontSize: 20 }]}>
            Tambah Teknisi
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          {FIELDS.map(({ key, label, props }) => (
            <View key={key} style={{ marginBottom: 14 }}>
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "600",
                  color: theme.text,
                  marginBottom: 6,
                }}
              >
                {label}
              </Text>
              <TextInput
                value={form[key]}
                onChangeText={(value) =>
                  setForm((prev) => ({ ...prev, [key]: value }))
                }
                accessibilityLabel={label}
                editable={!isSaving}
                autoCapitalize="none"
                autoCorrect={false}
                {...props}
                style={{
                  backgroundColor: theme.inputBg,
                  borderWidth: 1,
                  borderColor: theme.border,
                  borderRadius: 12,
                  padding: 13,
                  fontSize: 14,
                  color: theme.text,
                }}
              />
            </View>
          ))}

          {message && (
            <View
              accessibilityLiveRegion="polite"
              style={{
                padding: 12,
                borderRadius: 12,
                marginBottom: 14,
                backgroundColor: isError ? theme.dangerBg : theme.successBg,
              }}
            >
              <Text
                style={{
                  fontSize: 13,
                  color: isError ? theme.dangerText : theme.successText,
                }}
              >
                {message.text}
              </Text>
            </View>
          )}

          <Pressable
            onPress={handleSubmit}
            disabled={isSaving}
            accessibilityRole="button"
            style={{
              minHeight: 48,
              borderRadius: 12,
              backgroundColor: theme.primaryDark,
              alignItems: "center",
              justifyContent: "center",
              opacity: isSaving ? 0.7 : 1,
            }}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={{ fontWeight: "700", color: "#ffffff" }}>
                Buat akun teknisi
              </Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
