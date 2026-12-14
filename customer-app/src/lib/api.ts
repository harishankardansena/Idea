import {
  AddressDto,
  ApiResponse,
  AuthTokensDto,
  AuthUserDto,
  BookingDto,
  BookingType,
  CategoryDto,
  PaymentMethod,
  PaymentOrderDto,
  PaymentRecordDto,
  ProviderSummaryDto,
  QuotationDto,
  ReviewDto,
  ServiceDto,
  ServiceZoneDto,
  SupportTicketDto,
  UserRole,
} from '@/types/shared';

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:4000/api/v1';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status = 500, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface AuthHooks {
  getAccessToken: () => string | null;
  getRefreshToken: () => string | null;
  onTokensRefreshed: (tokens: AuthTokensDto) => Promise<void>;
  onAuthFailed: () => Promise<void>;
}

let authHooks: AuthHooks | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function registerApiAuthHooks(hooks: AuthHooks): void {
  authHooks = hooks;
}

async function performRefresh(): Promise<string | null> {
  if (!authHooks) return null;
  const refreshToken = authHooks.getRefreshToken();
  if (!refreshToken) return null;

  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      const json = (await response.json()) as ApiResponse<AuthTokensDto>;
      if (!response.ok || !json.success || !json.data) {
        await authHooks?.onAuthFailed();
        return null;
      }
      await authHooks?.onTokensRefreshed(json.data);
      return json.data.accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  skipAuth?: boolean;
  retryOn401?: boolean;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = `${API_BASE_URL}${normalizedPath}`;
  if (!query) return base;

  const pairs: string[] = [];
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    }
  });

  return pairs.length > 0 ? `${base}?${pairs.join('&')}` : base;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, skipAuth = false, retryOn401 = true } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (!skipAuth && authHooks) {
    const token = authHooks.getAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const response = await fetch(buildUrl(path, query), {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (response.status === 401 && !skipAuth && retryOn401 && authHooks) {
    const newAccessToken = await performRefresh();
    if (newAccessToken) {
      return request<T>(path, { ...options, retryOn401: false });
    }
  }

  let json: ApiResponse<T> | null = null;
  try {
    json = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiError(
      `Unexpected server response (${response.status})`,
      response.status,
      'INVALID_JSON'
    );
  }

  if (!response.ok || !json.success) {
    throw new ApiError(
      json.error?.message || json.message || `Request failed with status ${response.status}`,
      response.status,
      json.error?.code || 'REQUEST_FAILED',
      json.error?.details
    );
  }

  return json.data as T;
}

export interface CreateBookingPayload {
  cityId: string;
  categoryId: string;
  serviceId: string;
  bookingType: BookingType;
  scheduledAt?: string;
  customerAddress: string;
  latitude: number;
  longitude: number;
  description?: string;
  photoKeys?: string[];
  paymentMethod: PaymentMethod;
}

export interface CreateAddressPayload {
  label: string;
  fullText: string;
  landmark?: string;
  latitude: number;
  longitude: number;
  isDefault?: boolean;
}

export interface CreateSupportTicketPayload {
  bookingId?: string;
  subject: string;
  message: string;
}

function unwrapList<T>(res: T[] | { items?: T[] } | null | undefined): T[] {
  if (Array.isArray(res)) return res;
  if (res && typeof res === 'object' && Array.isArray(res.items)) return res.items;
  return [];
}

export const api = {
  // Authentication
  sendOtp: (phone: string, role: UserRole = UserRole.CUSTOMER) =>
    request<{ message?: string; devOtp?: string; expiresInSeconds?: number }>('/auth/send-otp', {
      method: 'POST',
      body: { phone, role },
      skipAuth: true,
    }),

  verifyOtp: (phone: string, otp: string, name?: string) =>
    request<AuthTokensDto>('/auth/verify-otp', {
      method: 'POST',
      body: { phone, otp, role: UserRole.CUSTOMER, ...(name ? { name } : {}) },
      skipAuth: true,
    }),

  logout: (refreshToken?: string | null) =>
    request<{ loggedOut?: boolean }>('/auth/logout', {
      method: 'POST',
      body: refreshToken ? { refreshToken } : {},
      retryOn401: false,
    }),

  getMe: () => request<AuthUserDto>('/auth/me'),

  // Discovery (Zones, Categories, Services, Nearby Providers)
  getActiveZones: () => request<ServiceZoneDto[]>('/zones/active'),

  getCategories: () => request<CategoryDto[]>('/services/categories'),

  getServices: (params?: { categoryId?: string; search?: string }) =>
    request<ServiceDto[]>('/services', { query: params }),

  getNearbyProviders: (params: {
    lat: number;
    lng: number;
    categoryId?: string;
    cityId?: string;
    radiusKm?: number;
  }) => request<ProviderSummaryDto[]>('/providers/nearby', { query: params }),

  getProviderById: (id: string) => request<ProviderSummaryDto>(`/providers/${id}`),

  // Customer Addresses
  getAddresses: () => request<AddressDto[]>('/addresses'),

  createAddress: (payload: CreateAddressPayload) =>
    request<AddressDto>('/addresses', { method: 'POST', body: payload }),

  deleteAddress: (id: string) =>
    request<{ deleted: boolean }>(`/addresses/${id}`, { method: 'DELETE' }),

  // Bookings
  createBooking: (payload: CreateBookingPayload) =>
    request<BookingDto>('/bookings', { method: 'POST', body: payload }),

  getBookings: async (params?: { status?: string; scope?: 'upcoming' | 'past' }) => {
    const res = await request<BookingDto[] | { items?: BookingDto[] }>('/bookings', {
      query: params,
    });
    return unwrapList(res);
  },

  getBookingById: (id: string) => request<BookingDto>(`/bookings/${id}`),

  cancelBooking: (id: string, reason?: string) =>
    request<BookingDto>(`/bookings/${id}/cancel`, {
      method: 'POST',
      body: { reason: reason || 'Cancelled by customer' },
    }),

  respondExtraWork: (id: string, approve: boolean) =>
    request<BookingDto>(`/bookings/${id}/extra-work/respond`, {
      method: 'POST',
      body: { approved: approve },
    }),

  confirmCompletion: (id: string) =>
    request<BookingDto>(`/bookings/${id}/confirm-completion`, {
      method: 'POST',
      body: {},
    }),

  submitReview: (id: string, rating: number, comment?: string) =>
    request<ReviewDto>(`/bookings/${id}/review`, {
      method: 'POST',
      body: { rating, ...(comment ? { comment } : {}) },
    }),

  // Quotations
  getBookingQuotations: (bookingId: string) =>
    request<QuotationDto[]>(`/bookings/${bookingId}/quotations`),

  acceptQuotation: (quotationId: string) =>
    request<BookingDto>(`/quotations/${quotationId}/accept`, { method: 'POST', body: {} }),

  rejectQuotation: (quotationId: string) =>
    request<QuotationDto>(`/quotations/${quotationId}/reject`, { method: 'POST', body: {} }),

  // Payments
  createPaymentOrder: async (bookingId: string): Promise<PaymentOrderDto> => {
    const res = await request<
      | PaymentOrderDto
      | {
          order: { id: string; amount: number; currency: string };
          razorpayKeyId: string;
          isMock?: boolean;
          checkoutPath?: string;
        }
    >('/payments/create-order', {
      method: 'POST',
      body: { bookingId },
    });

    if ('order' in res && res.order) {
      return {
        orderId: res.order.id,
        amountPaise: res.order.amount,
        currency: res.order.currency,
        keyId: res.razorpayKeyId,
        bookingId,
        mock: res.isMock,
        checkoutUrl: res.checkoutPath ? `${API_BASE_URL}${res.checkoutPath}` : undefined,
      };
    }
    return res as PaymentOrderDto;
  },

  verifyPayment: (payload: {
    bookingId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) =>
    request<{ payment: PaymentRecordDto; booking?: BookingDto }>('/payments/verify', {
      method: 'POST',
      body: payload,
    }),

  getPaymentHistory: async () => {
    const res = await request<PaymentRecordDto[] | { items?: PaymentRecordDto[] }>(
      '/payments/history'
    );
    return unwrapList(res);
  },

  // Support Tickets
  getSupportTickets: async () => {
    const res = await request<SupportTicketDto[] | { items?: SupportTicketDto[] }>(
      '/support/tickets'
    );
    return unwrapList(res);
  },

  createSupportTicket: (payload: CreateSupportTicketPayload) =>
    request<SupportTicketDto>('/support/tickets', { method: 'POST', body: payload }),
};
