// =============================================
// ROOT LAYOUT — Navigasi Page, AuthProvider, Route Guard + Role Routing (Modul 4)
// & Notification Lifecycle Listeners + Deep Linking (Modul 6)
// =============================================

import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Text, View } from "react-native";
import {
  Stack,
  useRootNavigationState,
  useRouter,
  useSegments,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { ThemeProvider, useTheme } from "../context/ThemeContext";
import { NetworkProvider } from "../context/NetworkContext";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { CatalogProvider } from "../context/CatalogContext";
import { ReportProvider, useReports } from "../context/ReportContext";
import OfflineBanner from "../components/OfflineBanner";
import {
  NotificationRouteData,
  registerAndSyncPushToken,
} from "../lib/notificationService";
// @ts-ignore
import "../constants/theme.css";

const PUBLIC_ROUTES = ["tentang"];

function resolveNotificationScreen(rawData: unknown): string {
  const data = (rawData ?? {}) as NotificationRouteData;
  if (typeof data.screen === "string" && data.screen.startsWith("/")) {
    return data.screen;
  }
  if (typeof data.reportId === "string" && data.reportId.length > 0) {
    return `/(app)/detail/${data.reportId}`;
  }
  return "/(app)";
}

function AppNavigation() {
  const { isDark, theme } = useTheme();
  const { session, role, isLoading, isRecovering } = useAuth();
  const { refreshReports } = useReports();
  const segments = useSegments();
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();

  const [pendingScreen, setPendingScreen] = useState<string | null>(null);
  const notificationListener = useRef<Notifications.EventSubscription | null>(
    null
  );
  const responseListener = useRef<Notifications.EventSubscription | null>(null);
  const handledResponseIdRef = useRef<string | null>(null);

  const segmentList = segments as readonly string[];
  const seg0 = segmentList[0];
  const seg1 = segmentList[1];

  const defaultHomeRoute =
    role === "admin"
      ? "/(app)/admin"
      : role === "teknisi"
        ? "/(app)/teknisi"
        : "/(app)";

  const inAuthGroup = seg0 === "(auth)";
  const inPublicRoute = seg0 ? PUBLIC_ROUTES.includes(seg0) : false;
  const isOnAppHome = seg0 === "(app)" && (!seg1 || seg1 === "index");
  const isOnRoleHome =
    seg0 === "(app)" &&
    segmentList.length === 2 &&
    "/(app)/" + seg1 === defaultHomeRoute;
  // Admin & teknisi punya beranda sendiri; halaman admin tertutup untuk role lain
  const isOnWrongHome =
    (isOnAppHome && defaultHomeRoute !== "/(app)") ||
    (seg0 === "(app)" && seg1 === "admin" && role !== "admin");
  const isNavReady = Boolean(rootNavigationState?.key);

  const needsRedirect =
    isNavReady &&
    !isLoading &&
    ((!session && !inAuthGroup && !inPublicRoute) ||
      (Boolean(session) &&
        !isRecovering &&
        (inAuthGroup || isOnWrongHome)));

  // Route Protection Guard & Role-Based Home Redirect
  useEffect(() => {
    // RULE 1: Tahan navigasi jika Auth masih loading atau navigator belum siap
    if (isLoading || !isNavReady) return;

    // RULE 2: Belum login & mencoba masuk area aplikasi (selain auth & rute publik) -> arahkan ke login
    if (!session && !inAuthGroup && !inPublicRoute) {
      router.replace("/(auth)/login");
      return;
    }

    // RULE 3: Sudah login di halaman auth, atau berada di halaman milik role lain -> arahkan ke beranda sesuai role
    // Kecuali sedang proses reset password
    if (session && !isRecovering && (inAuthGroup || isOnWrongHome)) {
      router.replace(defaultHomeRoute as any);
    }
  }, [
    session,
    isLoading,
    isRecovering,
    inAuthGroup,
    inPublicRoute,
    isOnWrongHome,
    defaultHomeRoute,
    isNavReady,
    router,
  ]);

  // Registrasi & sinkronisasi ExponentPushToken otomatis setelah login (Modul 6)
  useEffect(() => {
    if (!session?.user?.id || Platform.OS === "web") return;
    registerAndSyncPushToken();
  }, [session?.user?.id]);

  // Listener Siklus Hidup Notifikasi: Cold-Start, Foreground, & Background Tap (Modul 6)
  useEffect(() => {
    if (Platform.OS === "web") return;

    const handleNotificationResponse = (
      response: Notifications.NotificationResponse | null
    ) => {
      if (!response) return;

      const responseId = response.notification.request.identifier;
      if (handledResponseIdRef.current === responseId) return;
      handledResponseIdRef.current = responseId;

      const data = response.notification.request.content.data;
      const targetScreen = resolveNotificationScreen(data);
      console.log("[SiLapor Notif] Ketukan diterima, target:", targetScreen);
      setPendingScreen(targetScreen);
    };

    // 1. Cold-Start: aplikasi dibuka dari kondisi mati dengan mengetuk notifikasi
    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) {
        console.log("[SiLapor Notif] App diluncurkan dari Cold-Start");
        handleNotificationResponse(response);
      }
    });

    // 2. Foreground: notifikasi tiba saat aplikasi sedang dibuka di layar
    notificationListener.current =
      Notifications.addNotificationReceivedListener((notification) => {
        console.log(
          "[SiLapor Notif] Notifikasi foreground masuk:",
          notification.request.content
        );
        // Segarkan data laporan otomatis jika ada laporan baru / update status
        if (session?.user?.id) {
          refreshReports();
        }
      });

    // 3. Background / Foreground Tap: pengguna mengetuk banner notifikasi
    responseListener.current =
      Notifications.addNotificationResponseReceivedListener((response) => {
        if (session?.user?.id) {
          refreshReports();
        }
        handleNotificationResponse(response);
      });

    // 4. Cleanup subscription agar tidak terjadi memory leak
    return () => {
      notificationListener.current?.remove();
      responseListener.current?.remove();
    };
  }, [session?.user?.id, refreshReports]);

  // Eksekusi navigasi tertunda setelah navigator, sesi autentikasi, & beranda role siap
  useEffect(() => {
    if (
      !pendingScreen ||
      !isNavReady ||
      isLoading ||
      !session ||
      inAuthGroup ||
      isOnWrongHome
    ) {
      return;
    }

    const target =
      pendingScreen === "/(app)" ? defaultHomeRoute : pendingScreen;

    setPendingScreen(null);

    if (target === defaultHomeRoute && isOnRoleHome) {
      return;
    }

    router.push(target as any);
  }, [
    pendingScreen,
    isNavReady,
    isLoading,
    session,
    inAuthGroup,
    isOnWrongHome,
    isOnRoleHome,
    defaultHomeRoute,
    router,
  ]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <OfflineBanner />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen name="(app)" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="tentang" />
      </Stack>

      {/* Anti-flicker shield saat pengecekan token SecureStore atau redirect role */}
      {(isLoading || !isNavReady || needsRedirect) && (
        <View
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: theme.background,
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
          }}
        >
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
            Memverifikasi sesi SiLapor...
          </Text>
        </View>
      )}
    </View>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <NetworkProvider>
        <AuthProvider>
          <CatalogProvider>
            <ReportProvider>
              <AppNavigation />
            </ReportProvider>
          </CatalogProvider>
        </AuthProvider>
      </NetworkProvider>
    </ThemeProvider>
  );
}