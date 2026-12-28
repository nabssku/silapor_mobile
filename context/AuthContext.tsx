// =============================================
// AUTH CONTEXT & HOOKS — Modul 4: Global Auth State & Real-time Session
// Menerapkan: Rehidrasi Sesi SecureStore, onAuthStateChange() & Reset Password OTP
// =============================================

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  ReactNode,
} from "react";
import { AppState } from "react-native";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { useNetwork } from "./NetworkContext";
import { UserProfile, UserRole } from "../types";
import { unregisterCurrentPushToken } from "../lib/notificationService";
import {
  getErrorMessage,
  isNetworkError,
  isOnlineSnapshot,
  OFFLINE_MESSAGE,
} from "../lib/network";
import {
  clearUserReadableCache,
  loadPendingQueue,
  loadProfileCache,
  removeProfileCache,
  saveProfileCache,
} from "../lib/offlineStorage";
import { removePendingFiles } from "../lib/offlineQueue";

async function clearUserOfflineData(userId: string): Promise<void> {
  try {
    const pending = await loadPendingQueue(userId);
    await Promise.all(pending.map((item) => removePendingFiles(item)));
  } catch (error) {
    console.warn("[SiLapor Offline] Gagal menghapus file antrean:", error);
  }
  await clearUserReadableCache(userId);
}

interface SignUpParams {
  email: string;
  password: string;
  fullName: string;
  nimNidn: string;
  role?: UserRole;

  //tambahan
  prodi: string;
}

interface AuthActionResult {
  error: string | null;
  needsEmailConfirmation?: boolean;
}

interface AuthContextType {
  session: Session | null;
  user: User | null;
  role: UserRole;
  isLoading: boolean;
  isRecovering: boolean;
  suspensionNotice: string | null;
  clearSuspensionNotice: () => void;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (params: SignUpParams) => Promise<AuthActionResult>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  resetPassword: (
    email: string,
    code: string,
    newPassword: string
  ) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
}

// Dipakai bila profil belum bisa dibaca. Role admin tidak pernah diambil dari
// metadata karena metadata bisa diubah oleh pemilik akun.
function roleFromMetadata(user: User | null): UserRole {
  const raw = user?.user_metadata?.role;
  return raw === "dosen" || raw === "teknisi" ? raw : "mahasiswa";
}

const SUSPENDED_MESSAGE =
  "Akun Anda sedang ditangguhkan. Hubungi admin SiLapor untuk mengaktifkannya kembali.";

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
- Penyedia status autentikasi global yang memulihkan sesi dari penyimpanan terenkripsi
- saat aplikasi dimulai dan mendengarkan perubahan sesi Supabase secara real-time.
 */
export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const { isOnline, isReady: isNetworkReady } = useNetwork();
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isSessionLoading, setIsSessionLoading] = useState<boolean>(true);
  const [isRecovering, setIsRecovering] = useState<boolean>(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [checkedUserId, setCheckedUserId] = useState<string | null>(null);
  const [suspensionNotice, setSuspensionNotice] = useState<string | null>(null);
  const userId = user?.id ?? null;

  const checkProfile = useCallback(async (id: string) => {
    // Saat offline, pakai profil terakhir yang tersimpan agar role tetap benar
    const applyCachedProfile = async (): Promise<boolean> => {
      const cached = await loadProfileCache(id);
      if (!cached) return false;
      if (cached.is_suspended) {
        setSuspensionNotice(SUSPENDED_MESSAGE);
        await clearUserOfflineData(id);
        await supabase.auth.signOut({ scope: "local" });
        return true;
      }
      setProfile(cached);
      return true;
    };

    if (!isOnlineSnapshot()) {
      await applyCachedProfile();
      return;
    }

    try {
      const { data, error } = await supabase
        .from("user_profiles")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (error) {
        if (isNetworkError(error) && (await applyCachedProfile())) return;
        console.warn("Gagal memuat profil akun:", error.message);
        return;
      }

      const nextProfile = data as UserProfile | null;
      if (nextProfile?.is_suspended) {
        setSuspensionNotice(
          nextProfile.suspended_reason
            ? SUSPENDED_MESSAGE + " Alasan: " + nextProfile.suspended_reason
            : SUSPENDED_MESSAGE
        );
        await removeProfileCache(id);
        await clearUserOfflineData(id);
        await supabase.auth.signOut({ scope: "local" });
        return;
      }

      setProfile(nextProfile);
      if (nextProfile) {
        setSuspensionNotice(null);
        void saveProfileCache(id, nextProfile);
      } else {
        await removeProfileCache(id);
      }
    } catch (error) {
      if (await applyCachedProfile()) return;
      console.warn("Gagal memeriksa akun:", error);
    }
  }, []);

  // Bersihkan cache data milik akun sebelumnya saat logout / ganti akun
  const previousUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    const previousUserId = previousUserIdRef.current;
    if (previousUserId && previousUserId !== userId) {
      void clearUserOfflineData(previousUserId);
    }
    previousUserIdRef.current = userId;
  }, [userId]);

  // Periksa role & penangguhan saat akun berganti, status jaringan siap,
  // atau aplikasi dibuka lagi. Saat offline memakai profil tersimpan.
  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setCheckedUserId(null);
      return;
    }
    if (!isNetworkReady) return;

    let isActive = true;
    checkProfile(userId)
      .catch((err) => console.warn("Gagal memeriksa akun:", err))
      .finally(() => {
        if (isActive) setCheckedUserId(userId);
      });

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        checkProfile(userId).catch((err) =>
          console.warn("Gagal memeriksa akun:", err)
        );
      }
    });

    return () => {
      isActive = false;
      subscription.remove();
    };
  }, [userId, isNetworkReady, isOnline, checkProfile]);

  const role =
    profile && profile.id === userId ? profile.role : roleFromMetadata(user);
  const isLoading =
    isSessionLoading || (userId !== null && checkedUserId !== userId);

  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) {
          console.warn("Gagal memulihkan sesi:", error.message);
        }
        if (isMounted) {
          setSession(data.session ?? null);
          setUser(data.session?.user ?? null);
        }
      } catch (err) {
        console.warn("Kesalahan saat memeriksa sesi:", err);
      } finally {
        if (isMounted) {
          setIsSessionLoading(false);
        }
      }
    };

    restoreSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);
      setIsSessionLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (
    email: string,
    password: string
  ): Promise<AuthActionResult> => {
    setSuspensionNotice(null);
    if (!isOnlineSnapshot()) {
      return { error: OFFLINE_MESSAGE + " Login membutuhkan koneksi internet." };
    }
    const cleanEmail = email.trim();
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error?.code === "user_banned") {
        return { error: SUSPENDED_MESSAGE };
      }
      return { error: error ? getErrorMessage(error, error.message) : null };
    } catch (error) {
      return {
        error: getErrorMessage(error, "Gagal masuk ke akun."),
      };
    }
  };

  const signUp = async ({
    email,
    password,
    fullName,
    nimNidn,
    prodi,
    role = "mahasiswa",
  }: SignUpParams): Promise<AuthActionResult> => {
    const cleanEmail = email.trim();
    const cleanName = fullName.trim();
    const cleanNim = nimNidn.trim();

    //Tambahan prodi
    const cleanProdi = prodi.trim();

    if (!isOnlineSnapshot()) {
      return {
        error: OFFLINE_MESSAGE + " Pendaftaran membutuhkan koneksi internet.",
      };
    }

    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: cleanName,
            nim_nidn: cleanNim,
            role,
            prodi: cleanProdi,
          },
        },
      });

      if (error) {
        return { error: getErrorMessage(error, error.message) };
      }

      return {
        error: null,
        needsEmailConfirmation: !data.session,
      };
    } catch (error) {
      return { error: getErrorMessage(error, "Gagal mendaftar.") };
    }
  };

  // Kirim kode OTP reset password ke email
  const requestPasswordReset = async (
    email: string
  ): Promise<AuthActionResult> => {
    if (!isOnlineSnapshot()) {
      return { error: OFFLINE_MESSAGE };
    }
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim()
      );
      return { error: error ? getErrorMessage(error, error.message) : null };
    } catch (error) {
      return { error: getErrorMessage(error, "Gagal mengirim kode reset.") };
    }
  };

  // Verifikasi kode OTP lalu simpan password baru
  const resetPassword = async (
    email: string,
    code: string,
    newPassword: string
  ): Promise<AuthActionResult> => {
    setSuspensionNotice(null);
    if (!isOnlineSnapshot()) {
      return { error: OFFLINE_MESSAGE };
    }
    // Tahan redirect selama password belum selesai diganti
    setIsRecovering(true);

    try {
      const { error: otpError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: code.trim(),
        type: "recovery",
      });
      if (otpError) {
        return { error: otpError.message };
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateError) {
        // Kode sudah terpakai, jadi sesi dibuang dan user minta kode baru
        await unregisterCurrentPushToken();
        await supabase.auth.signOut({ scope: "local" });
        return { error: updateError.message + " Silakan minta kode baru." };
      }

      return { error: null };
    } finally {
      setIsRecovering(false);
    }
  };

  const signOut = async (): Promise<void> => {
    // Modul 6: Hapus push token perangkat agar tidak lagi menerima notif akun lama
    await unregisterCurrentPushToken();

    const currentUserId = user?.id ?? null;

    // Saat offline langsung hapus sesi lokal tanpa menunggu request server
    if (!isOnlineSnapshot()) {
      const { error: localError } = await supabase.auth.signOut({
        scope: "local",
      });
      if (localError) {
        console.warn("Gagal keluar dari sesi:", localError.message);
        throw localError;
      }
    } else {
      const { error } = await supabase.auth.signOut();
      if (error) {
        // Tetap izinkan logout saat offline: hapus sesi lokal saja
        if (isNetworkError(error) || !isOnlineSnapshot()) {
          const { error: localError } = await supabase.auth.signOut({
            scope: "local",
          });
          if (localError) {
            console.warn("Gagal keluar dari sesi:", localError.message);
            throw localError;
          }
        } else {
          console.warn("Gagal keluar dari sesi:", error.message);
          throw error;
        }
      }
    }
    if (currentUserId) {
      await clearUserOfflineData(currentUserId);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        role,
        isLoading,
        isRecovering,
        suspensionNotice,
        clearSuspensionNotice: () => setSuspensionNotice(null),
        signIn,
        signUp,
        requestPasswordReset,
        resetPassword,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth harus digunakan di dalam AuthProvider");
  }
  return context;
};