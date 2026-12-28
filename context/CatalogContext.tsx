// =============================================
// CATALOG CONTEXT — Kategori & lokasi dari Supabase
// Menyimpan master data agar semua layar memakai data yang sama.
// Mendukung cache offline per akun.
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
import { Category, Location } from "../types";
import { fetchCategories, fetchLocations } from "../functions/masterData";
import { useAuth } from "./AuthContext";
import { useNetwork } from "./NetworkContext";
import {
  getErrorMessage,
  isNetworkError,
  isOnlineSnapshot,
  OFFLINE_CACHE_MISS_MESSAGE,
} from "../lib/network";
import { loadCatalogCache, saveCatalogCache } from "../lib/offlineStorage";

interface CatalogContextType {
  categories: Category[];
  locations: Location[];
  isLoading: boolean;
  error: string | null;
  refreshCatalog: () => Promise<void>;
}

const CatalogContext = createContext<CatalogContextType | undefined>(undefined);

export const CatalogProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { isOnline, isReady: isNetworkReady } = useNetwork();

  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  // Mencegah cache lama menimpa data segar dari jaringan
  const networkResolvedRef = useRef(false);

  // Tampilkan cache terlebih dahulu agar layar langsung terisi saat cold-start offline
  useEffect(() => {
    let isActive = true;
    networkResolvedRef.current = false;
    setCategories([]);
    setLocations([]);
    setError(null);

    if (!userId) {
      setIsLoading(false);
      return;
    }

    loadCatalogCache(userId)
      .then((cached) => {
        if (!isActive || !cached || networkResolvedRef.current) return;
        setCategories(cached.categories);
        setLocations(cached.locations);
      })
      .catch(() => {
        // Abaikan kegagalan baca cache
      });

    return () => {
      isActive = false;
    };
  }, [userId]);

  const refreshCatalog = useCallback(async () => {
    const currentRequest = ++requestId.current;
    if (!userId) {
      setCategories([]);
      setLocations([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    const applyCacheFallback = async (fallbackError: string) => {
      const cached = await loadCatalogCache(userId);
      if (currentRequest !== requestId.current) return;
      if (cached) {
        setCategories(cached.categories);
        setLocations(cached.locations);
        setError(null);
      } else {
        setError(fallbackError);
      }
    };

    if (!isOnlineSnapshot()) {
      await applyCacheFallback(OFFLINE_CACHE_MISS_MESSAGE);
      if (currentRequest === requestId.current) {
        networkResolvedRef.current = true;
        setIsLoading(false);
      }
      return;
    }

    try {
      const [nextCategories, nextLocations] = await Promise.all([
        fetchCategories(),
        fetchLocations(),
      ]);
      if (currentRequest !== requestId.current) return;
      networkResolvedRef.current = true;
      setCategories(nextCategories);
      setLocations(nextLocations);
      void saveCatalogCache(userId, nextCategories, nextLocations);
    } catch (err) {
      if (currentRequest !== requestId.current) return;
      networkResolvedRef.current = true;
      if (isNetworkError(err)) {
        await applyCacheFallback(OFFLINE_CACHE_MISS_MESSAGE);
      } else {
        setError(getErrorMessage(err, "Gagal memuat kategori & lokasi."));
      }
    } finally {
      if (currentRequest === requestId.current) {
        setIsLoading(false);
      }
    }
  }, [userId]);

  // Muat ulang saat akun berganti, status jaringan siap, atau koneksi kembali online
  useEffect(() => {
    if (!isNetworkReady) return;
    refreshCatalog();
    return () => {
      requestId.current += 1;
    };
  }, [refreshCatalog, isOnline, isNetworkReady]);

  return (
    <CatalogContext.Provider
      value={{ categories, locations, isLoading, error, refreshCatalog }}
    >
      {children}
    </CatalogContext.Provider>
  );
};

export const useCatalog = (): CatalogContextType => {
  const context = useContext(CatalogContext);
  if (!context) {
    throw new Error("useCatalog harus digunakan di dalam CatalogProvider");
  }
  return context;
};
