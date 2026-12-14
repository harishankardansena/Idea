import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AuthTokensDto, AuthUserDto, UserRole } from '@chs/shared';
import { ApiError, api, setAuthExpiredListener, tokenStorage } from '@/lib/api';

interface SendOtpResponse {
  message: string;
  devOtp?: string;
  otp?: string;
}

interface AuthContextValue {
  user: AuthUserDto | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  sendOtp: (phone: string) => Promise<{ message: string; devOtp?: string }>;
  verifyOtp: (phone: string, otp: string) => Promise<AuthUserDto>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserDto | null>(() => {
    const stored = tokenStorage.getUser<AuthUserDto>();
    return stored && stored.role === UserRole.ADMIN ? stored : null;
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const clearSession = useCallback(() => {
    tokenStorage.clear();
    setUser(null);
  }, []);

  useEffect(() => {
    setAuthExpiredListener(() => {
      setUser(null);
    });
    return () => {
      setAuthExpiredListener(null);
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    async function bootstrapSession() {
      const accessToken = tokenStorage.getAccessToken();
      const refreshToken = tokenStorage.getRefreshToken();
      if (!accessToken && !refreshToken) {
        if (mounted) {
          clearSession();
          setIsLoading(false);
        }
        return;
      }

      try {
        const me = await api.get<AuthUserDto>('/auth/me');
        if (!mounted) return;
        if (me.role !== UserRole.ADMIN) {
          clearSession();
        } else {
          tokenStorage.setUser(me);
          setUser(me);
        }
      } catch {
        if (mounted) {
          clearSession();
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    bootstrapSession();
    return () => {
      mounted = false;
    };
  }, [clearSession]);

  const sendOtp = useCallback(async (phone: string) => {
    const res = await api.post<SendOtpResponse>('/auth/send-otp', { phone }, { skipAuth: true });
    return {
      message: res?.message || 'OTP sent successfully',
      devOtp: res?.devOtp ?? res?.otp,
    };
  }, []);

  const verifyOtp = useCallback(
    async (phone: string, otp: string): Promise<AuthUserDto> => {
      const res = await api.post<AuthTokensDto>(
        '/auth/verify-otp',
        { phone, otp },
        { skipAuth: true }
      );

      if (!res?.user || !res?.accessToken) {
        throw new ApiError('Invalid authentication response from server.', 500, 'INVALID_AUTH');
      }

      if (res.user.role !== UserRole.ADMIN) {
        clearSession();
        throw new ApiError(
          `Access denied. Role "${res.user.role}" is not authorized for the Admin Dashboard.`,
          403,
          'ADMIN_ONLY'
        );
      }

      tokenStorage.setTokens(res.accessToken, res.refreshToken);
      tokenStorage.setUser(res.user);
      setUser(res.user);
      return res.user;
    },
    [clearSession]
  );

  const logout = useCallback(async () => {
    const refreshToken = tokenStorage.getRefreshToken();
    try {
      if (refreshToken) {
        await api.post('/auth/logout', { refreshToken });
      }
    } catch {
      // Ignore network/token errors during logout
    } finally {
      clearSession();
    }
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user && user.role === UserRole.ADMIN),
        isLoading,
        sendOtp,
        verifyOtp,
        logout,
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
