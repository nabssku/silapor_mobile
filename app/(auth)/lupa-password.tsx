// =============================================
// HALAMAN LUPA PASSWORD — Reset via Kode OTP Email
// =============================================

import React, { useState } from "react";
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
import { useRouter } from "expo-router";
import { useTheme } from "../../context/ThemeContext";
import { useAuth } from "../../context/AuthContext";

export default function LupaPasswordScreen() {
  const router = useRouter();
  const { theme, styles } = useTheme();
  const { requestPasswordReset, resetPassword } = useAuth();

  const [isCodeSent, setIsCodeSent] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const sendCode = async () => {
    if (isSubmitting) return;
    setErrorMessage(null);
    setInfoMessage(null);

    if (!email.trim().includes("@")) {
      setErrorMessage("Format alamat email tidak valid.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await requestPasswordReset(email);
      if (result.error) {
        setErrorMessage(result.error);
        return;
      }
      setCode("");
      setIsCodeSent(true);
      setInfoMessage("Kalau email terdaftar, kode sudah dikirim. Cek inbox/spam.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal mengirim kode."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const savePassword = async () => {
    if (isSubmitting) return;
    setErrorMessage(null);
    setInfoMessage(null);

    if (code.trim().length < 6) {
      setErrorMessage("Masukkan kode dari email.");
      return;
    }
    if (password.length < 6) {
      setErrorMessage("Kata sandi minimal 6 karakter.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Konfirmasi kata sandi tidak sama.");
      return;
    }

    setIsSubmitting(true);
    try {
      // Kalau berhasil, redirect ke beranda diurus root layout
      const result = await resetPassword(email, code, password);
      if (result.error) {
        setErrorMessage(result.error);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal mengganti kata sandi."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderInput = (label: string, props: TextInputProps) => (
    <>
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
        placeholderTextColor={theme.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!isSubmitting}
        style={{
          backgroundColor: theme.inputBg,
          borderWidth: 1,
          borderColor: theme.border,
          borderRadius: 12,
          padding: 13,
          fontSize: 14,
          color: theme.text,
          marginBottom: 14,
        }}
        {...props}
      />
    </>
  );

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Lupa Password</Text>
        <Text style={styles.headerSubtitle}>Reset kata sandi akun SiLapor</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          {errorMessage && (
            <Text style={{ color: theme.dangerText, marginBottom: 12 }}>
              {errorMessage}
            </Text>
          )}
          {infoMessage && (
            <Text style={{ color: theme.successText, marginBottom: 12 }}>
              {infoMessage}
            </Text>
          )}

          {renderInput("Email", {
            value: email,
            onChangeText: setEmail,
            placeholder: "email kamu",
            keyboardType: "email-address",
            editable: !isSubmitting && !isCodeSent,
          })}

          {isCodeSent && (
            <>
              {renderInput("Kode dari Email", {
                value: code,
                onChangeText: setCode,
                placeholder: "Masukkan kode",
                keyboardType: "number-pad",
                maxLength: 10,
              })}
              {renderInput("Password Baru", {
                value: password,
                onChangeText: setPassword,
                placeholder: "Minimal 6 karakter",
                secureTextEntry: true,
              })}
              {renderInput("Ulangi Password Baru", {
                value: confirmPassword,
                onChangeText: setConfirmPassword,
                placeholder: "Ketik ulang password",
                secureTextEntry: true,
              })}
            </>
          )}

          <Pressable
            onPress={isCodeSent ? savePassword : sendCode}
            disabled={isSubmitting}
            style={{
              backgroundColor: theme.primary,
              borderRadius: 14,
              padding: 15,
              alignItems: "center",
              opacity: isSubmitting ? 0.7 : 1,
            }}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text
                style={{ color: "#ffffff", fontSize: 15, fontWeight: "bold" }}
              >
                {isCodeSent ? "Simpan Password" : "Kirim Kode"}
              </Text>
            )}
          </Pressable>

          {isCodeSent && (
            <Pressable
              onPress={sendCode}
              disabled={isSubmitting}
              style={{ marginTop: 16, alignItems: "center" }}
            >
              <Text style={{ color: theme.primary, fontWeight: "700" }}>
                Kirim ulang kode
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={() => router.replace("/(auth)/login" as any)}
            disabled={isSubmitting}
            style={{ marginTop: 16, alignItems: "center" }}
          >
            <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
              Kembali ke login
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}