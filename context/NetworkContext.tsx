// =============================================
// NETWORK CONTEXT — Status online/offline global (NetInfo)
// =============================================

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import NetInfo, { NetInfoState } from "@react-native-community/netinfo";
import { setOnlineSnapshot } from "../lib/network";

interface NetworkContextType {
  /** false saat perangkat tidak terhubung ke internet */
  isOnline: boolean;
  /** true setelah status jaringan awal berhasil dibaca */
  isReady: boolean;
}

const NetworkContext = createContext<NetworkContextType>({
  isOnline: false,
  isReady: false,
});

function resolveOnline(state: NetInfoState): boolean {
  if (state.isConnected === false) return false;
  if (state.isInternetReachable === false) return false;
  return true;
}

export const NetworkProvider = ({ children }: { children: ReactNode }) => {
  const [isOnline, setIsOnline] = useState(false);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const apply = (state: NetInfoState) => {
      const next = resolveOnline(state);
      setOnlineSnapshot(next);
      if (isMounted) {
        setIsOnline(next);
        setIsReady(true);
      }
    };

    NetInfo.fetch()
      .then(apply)
      .catch(() => {
        // Biarkan asumsi offline jika pengecekan awal gagal
        if (isMounted) setIsReady(true);
      });

    const unsubscribe = NetInfo.addEventListener(apply);
    return () => {
      isMounted = false;
      setOnlineSnapshot(false);
      unsubscribe();
    };
  }, []);

  return (
    <NetworkContext.Provider value={{ isOnline, isReady }}>
      {children}
    </NetworkContext.Provider>
  );
};

export const useNetwork = (): NetworkContextType => useContext(NetworkContext);
