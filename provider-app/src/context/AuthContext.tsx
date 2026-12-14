import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  api,
  ApiError,
  clearTokens,
  loadStoredTokens,
  saveTokens,
} from '../lib/api';
import { providerSocket } from '../lib/socket';
import {
  AuthUserDto,
  ProviderProfileDto,
  VerificationStatus,
} from '../types/shared';

interface AuthContextValue {
  user: AuthUserDto | null;
  providerProfile: ProviderProfileDto | null;
  verificationStatus: VerificationStatus | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  hasProviderProfile: boolean;
  signInWithOtp: (phone: string, otp: string) => Promise<void>;
  refreshProviderProfile: () => Promise<ProviderProfileDto | null>;
  setProviderProfile: React.Dispatch<React.SetStateAction<ProviderProfileDto | null>>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [providerProfile, setProviderProfile] = useState<ProviderProfileDto | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchProfileSafe = useCallback(async (): Promise<ProviderProfileDto | null> => {
    try {
      const profile = await api.getProviderProfile();
      setProviderProfile(profile);
      return profile;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setProviderProfile(null);
        return null;
      }
      throw err;
    }
  }, []);

  const bootstrapAuth = useCallback(async () => {
    setIsLoading(true);
    try {
      const { accessToken } = await loadStoredTokens();
      if (!accessToken) {
        setUser(null);
        setProviderProfile(null);
        return;
      }

      const me = await api.getMe();
      setUser(me);
      providerSocket.connect(accessToken);
      await fetchProfileSafe();
    } catch {
      await clearTokens();
      providerSocket.disconnect();
      setUser(null);
      setProviderProfile(null);
    } finally {
      setIsLoading(false);
    }
  }, [fetchProfileSafe]);

  useEffect(() => {
    void bootstrapAuth();
  }, [bootstrapAuth]);

  const signInWithOtp = useCallback(
    async (phone: string, otp: string) => {
      const tokens = await api.verifyOtp(phone, otp);
      await saveTokens(tokens.accessToken, tokens.refreshToken);
      setUser(tokens.user);
      providerSocket.connect(tokens.accessToken);
      try {
        await fetchProfileSafe();
      } catch {
        setProviderProfile(null);
      }
    },
    [fetchProfileSafe]
  );

  const refreshProviderProfile = useCallback(async () => {
    return fetchProfileSafe();
  }, [fetchProfileSafe]);

  const signOut = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Ignore network/logout error during local sign-out
    }
    await clearTokens();
    providerSocket.disconnect();
    setUser(null);
    setProviderProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        providerProfile,
        verificationStatus: providerProfile?.verificationStatus ?? null,
        isLoading,
        isAuthenticated: Boolean(user),
        hasProviderProfile: Boolean(providerProfile),
        signInWithOtp,
        refreshProviderProfile,
        setProviderProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
