import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ApiResponse,
  AuthTokensDto,
  AuthUserDto,
  BookingDto,
  BookingOfferDto,
  CategoryDto,
  PayoutDto,
  PresignedUploadResponse,
  ProviderAvailabilitySlot,
  ProviderEarningsDto,
  ProviderProfileDto,
  ServiceZoneDto,
  UserRole,
} from '../types/shared';

const ACCESS_TOKEN_KEY = '@cgseva_provider_access_token';
const REFRESH_TOKEN_KEY = '@cgseva_provider_refresh_token';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000/api/v1'
).replace(/\/+$/, '');

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status = 500, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let inMemoryAccessToken: string | null = null;
let inMemoryRefreshToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export async function loadStoredTokens(): Promise<{
  accessToken: string | null;
  refreshToken: string | null;
}> {
  const [accessToken, refreshToken] = await Promise.all([
    AsyncStorage.getItem(ACCESS_TOKEN_KEY),
    AsyncStorage.getItem(REFRESH_TOKEN_KEY),
  ]);
  inMemoryAccessToken = accessToken;
  inMemoryRefreshToken = refreshToken;
  return { accessToken, refreshToken };
}

export async function saveTokens(accessToken: string, refreshToken: string): Promise<void> {
  inMemoryAccessToken = accessToken;
  inMemoryRefreshToken = refreshToken;
  await Promise.all([
    AsyncStorage.setItem(ACCESS_TOKEN_KEY, accessToken),
    AsyncStorage.setItem(REFRESH_TOKEN_KEY, refreshToken),
  ]);
}

export async function clearTokens(): Promise<void> {
  inMemoryAccessToken = null;
  inMemoryRefreshToken = null;
  await Promise.all([
    AsyncStorage.removeItem(ACCESS_TOKEN_KEY),
    AsyncStorage.removeItem(REFRESH_TOKEN_KEY),
  ]);
}

export function getCurrentAccessToken(): string | null {
  return inMemoryAccessToken;
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const rt = inMemoryRefreshToken ?? (await AsyncStorage.getItem(REFRESH_TOKEN_KEY));
      if (!rt) return null;

      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: rt }),
      });

      if (!res.ok) {
        await clearTokens();
        return null;
      }

      const json = (await res.json()) as ApiResponse<{
        accessToken: string;
        refreshToken?: string;
      }>;
      const newAccess = json.data?.accessToken;
      const newRefresh = json.data?.refreshToken ?? rt;
      if (!newAccess) {
        await clearTokens();
        return null;
      }

      await saveTokens(newAccess, newRefresh);
      return newAccess;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  skipAuth?: boolean;
  retryOn401?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, skipAuth = false, retryOn401 = true } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (!skipAuth) {
    const token = inMemoryAccessToken ?? (await AsyncStorage.getItem(ACCESS_TOKEN_KEY));
    if (token) {
      inMemoryAccessToken = token;
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    throw new ApiError(
      err instanceof Error ? err.message : 'Network request failed',
      0,
      'NETWORK_ERROR'
    );
  }

  if (response.status === 401 && !skipAuth && retryOn401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return request<T>(path, { ...options, retryOn401: false });
    }
  }

  const text = await response.text();
  let parsed: ApiResponse<T> | Record<string, unknown> | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as ApiResponse<T>;
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errObj = (parsed as ApiResponse<T> | null)?.error;
    const msg =
      errObj?.message ||
      (parsed as ApiResponse<T> | null)?.message ||
      `Request failed (${response.status})`;
    throw new ApiError(msg, response.status, errObj?.code || 'HTTP_ERROR', errObj?.details);
  }

  if (parsed && typeof parsed === 'object' && 'success' in parsed) {
    const envelope = parsed as ApiResponse<T>;
    if (!envelope.success) {
      throw new ApiError(
        envelope.error?.message || envelope.message || 'Request failed',
        response.status,
        envelope.error?.code || 'API_ERROR',
        envelope.error?.details
      );
    }
    return envelope.data as T;
  }

  return parsed as T;
}

export interface ProviderRequestsResponse {
  offers: BookingOfferDto[];
  activeBookings: BookingDto[];
  scheduledBookings?: BookingDto[];
}

export interface RegisterProviderPayload {
  name: string;
  activeCityId: string;
  categoryIds: string[];
  skills: string[];
  experienceYears: number;
  maxRadiusKm: number;
  payoutAccountReference?: string;
}

export interface UpdateAvailabilityPayload {
  isOnline?: boolean;
  maxRadiusKm?: number;
  availability?: ProviderAvailabilitySlot[];
}

export const api = {
  // Authentication
  sendOtp: (phone: string) =>
    request<{ sent: boolean; devOtp?: string }>('/auth/send-otp', {
      method: 'POST',
      body: { phone, role: UserRole.PROVIDER },
      skipAuth: true,
    }),

  verifyOtp: (phone: string, otp: string) =>
    request<AuthTokensDto>('/auth/verify-otp', {
      method: 'POST',
      body: { phone, otp, role: UserRole.PROVIDER },
      skipAuth: true,
    }),

  logout: () =>
    request<{ loggedOut: boolean }>('/auth/logout', {
      method: 'POST',
      body: { refreshToken: inMemoryRefreshToken },
    }),

  getMe: () => request<AuthUserDto>('/auth/me'),

  // Zones & Categories
  getActiveZones: () => request<ServiceZoneDto[]>('/zones/active'),

  getCategories: () => request<CategoryDto[]>('/services/categories'),

  // Provider Onboarding & Profile
  registerProvider: (payload: RegisterProviderPayload) =>
    request<ProviderProfileDto>('/providers/register', {
      method: 'POST',
      body: payload,
    }),

  requestDocumentUploadUrl: (payload: {
    docType: string;
    contentType?: string;
    fileName?: string;
  }) =>
    request<PresignedUploadResponse>('/providers/documents', {
      method: 'POST',
      body: {
        docType: payload.docType,
        contentType: payload.contentType ?? 'image/jpeg',
        fileName: payload.fileName ?? `${payload.docType.toLowerCase()}.jpg`,
      },
    }),

  getProviderProfile: () => request<ProviderProfileDto>('/providers/profile'),

  updateAvailability: (payload: UpdateAvailabilityPayload) =>
    request<ProviderProfileDto>('/providers/availability', {
      method: 'PATCH',
      body: payload,
    }),

  updateLocation: (latitude: number, longitude: number) =>
    request<{ updated: boolean }>('/providers/location', {
      method: 'PATCH',
      body: { latitude, longitude },
    }),

  // Offers & Jobs
  getProviderRequests: () => request<ProviderRequestsResponse>('/providers/requests'),

  acceptOffer: (offerId: string) =>
    request<{ booking: BookingDto }>(`/offers/${offerId}/accept`, {
      method: 'POST',
    }),

  rejectOffer: (offerId: string) =>
    request<{ rejected: boolean }>(`/offers/${offerId}/reject`, {
      method: 'POST',
    }),

  // Active Booking Execution
  getBooking: (bookingId: string) => request<BookingDto>(`/bookings/${bookingId}`),

  markEnRoute: (bookingId: string) =>
    request<BookingDto>(`/bookings/${bookingId}/en-route`, {
      method: 'POST',
    }),

  markArrived: (bookingId: string) =>
    request<BookingDto>(`/bookings/${bookingId}/arrived`, {
      method: 'POST',
    }),

  startBooking: (bookingId: string, otp: string) =>
    request<BookingDto>(`/bookings/${bookingId}/start`, {
      method: 'POST',
      body: { otp },
    }),

  submitExtraWork: (
    bookingId: string,
    payload: { extraWorkAmountPaise: number; extraWorkDescription: string }
  ) =>
    request<BookingDto>(`/bookings/${bookingId}/extra-work`, {
      method: 'POST',
      body: payload,
    }),

  requestCompletionPhotoUploadUrl: (bookingId: string, fileName = 'completion.jpg') =>
    request<PresignedUploadResponse>('/providers/documents', {
      method: 'POST',
      body: {
        docType: 'COMPLETION',
        contentType: 'image/jpeg',
        fileName,
        notes: bookingId,
      },
    }),

  completeBooking: (
    bookingId: string,
    payload?: { completionPhotoKey?: string; notes?: string }
  ) =>
    request<BookingDto>(`/bookings/${bookingId}/complete`, {
      method: 'POST',
      body: payload ?? {},
    }),

  // Earnings & Payouts
  getEarnings: () => request<ProviderEarningsDto>('/providers/earnings'),

  getPayouts: async () => {
    const res = await request<PayoutDto[] | { payouts?: PayoutDto[] }>('/providers/payouts');
    if (Array.isArray(res)) return res;
    return Array.isArray(res?.payouts) ? res.payouts : [];
  },
};
