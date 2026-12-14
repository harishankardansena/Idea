import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api, registerApiAuthHooks } from '@/lib/api';
import { connectSocket, disconnectSocket } from '@/lib/socket';
import { getStoredItem, removeStoredItem, setStoredItem } from '@/lib/storage';
import { AuthTokensDto, AuthUserDto, UserRole } from '@/types/shared';

const STORAGE_KEYS = {
  ACCESS_TOKEN: 'cgseva_access_token',
  REFRESH_TOKEN: 'cgseva_refresh_token',
  USER: 'cgseva_auth_user',
} as const;

interface AuthContextValue {
  user: AuthUserDto | null;
  accessToken: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  sendOtp: (phone: string) => Promise<{ message?: string; devOtp?: string }>;
  verifyOtp: (phone: string, otp: string, name?: string) => Promise<AuthUserDto>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const accessTokenRef = useRef<string | null>(null);
  const refreshTokenRef = useRef<string | null>(null);

  const clearSession = useCallback(async () => {
    accessTokenRef.current = null;
    refreshTokenRef.current = null;
    setAccessToken(null);
    setUser(null);
    disconnectSocket();
    await Promise.all([
      removeStoredItem(STORAGE_KEYS.ACCESS_TOKEN),
      removeStoredItem(STORAGE_KEYS.REFRESH_TOKEN),
      removeStoredItem(STORAGE_KEYS.USER),
    ]);
  }, []);

  const persistSession = useCallback(async (tokens: AuthTokensDto) => {
    accessTokenRef.current = tokens.accessToken;
    refreshTokenRef.current = tokens.refreshToken;
    setAccessToken(tokens.accessToken);
    setUser(tokens.user);
    connectSocket(tokens.accessToken);

    await Promise.all([
      setStoredItem(STORAGE_KEYS.ACCESS_TOKEN, tokens.accessToken),
      setStoredItem(STORAGE_KEYS.REFRESH_TOKEN, tokens.refreshToken),
      setStoredItem(STORAGE_KEYS.USER, JSON.stringify(tokens.user)),
    ]);
  }, []);

  useEffect(() => {
    registerApiAuthHooks({
      getAccessToken: () => accessTokenRef.current,
      getRefreshToken: () => refreshTokenRef.current,
      onTokensRefreshed: persistSession,
      onAuthFailed: clearSession,
    });
  }, [clearSession, persistSession]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [storedAccess, storedRefresh, storedUserRaw] = await Promise.all([
          getStoredItem(STORAGE_KEYS.ACCESS_TOKEN),
          getStoredItem(STORAGE_KEYS.REFRESH_TOKEN),
          getStoredItem(STORAGE_KEYS.USER),
        ]);

        if (!active) return;

        if (storedAccess && storedRefresh) {
          accessTokenRef.current = storedAccess;
          refreshTokenRef.current = storedRefresh;
          setAccessToken(storedAccess);

          if (storedUserRaw) {
            try {
              setUser(JSON.parse(storedUserRaw) as AuthUserDto);
            } catch {
              // Ignore malformed cached user
            }
          }

          connectSocket(storedAccess);

          try {
            const freshUser = await api.getMe();
            if (active) {
              setUser(freshUser);
              await setStoredItem(STORAGE_KEYS.USER, JSON.stringify(freshUser));
            }
          } catch {
            // If token expired and refresh failed, clearSession was already invoked by api hook.
            if (active && !accessTokenRef.current) {
              await clearSession();
            }
          }
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [clearSession]);

  const sendOtp = useCallback(async (phone: string) => {
    return api.sendOtp(phone, UserRole.CUSTOMER);
  }, []);

  const verifyOtp = useCallback(
    async (phone: string, otp: string, name?: string) => {
      const tokens = await api.verifyOtp(phone, otp, name);
      await persistSession(tokens);
      return tokens.user;
    },
    [persistSession]
  );

  const refreshProfile = useCallback(async () => {
    const freshUser = await api.getMe();
    setUser(freshUser);
    await setStoredItem(STORAGE_KEYS.USER, JSON.stringify(freshUser));
  }, []);

  const logout = useCallback(async () => {
    try {
      if (accessTokenRef.current) {
        await api.logout(refreshTokenRef.current);
      }
    } catch {
      // Always clear local session even if server logout fails
    } finally {
      await clearSession();
    }
  }, [clearSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      isLoading,
      isAuthenticated: Boolean(accessToken && user),
      sendOtp,
      verifyOtp,
      refreshProfile,
      logout,
    }),
    [accessToken, isLoading, logout, refreshProfile, sendOtp, user, verifyOtp]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
