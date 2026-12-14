/**
 * Local mirror of packages/shared/src/* enums, constants, and types,
 * plus customer-app specific DTOs matching backend/prisma/schema.prisma.
 * Kept local inside customer-app to prevent Windows Metro monorepo hoisting issues.
 */

export enum UserRole {
  CUSTOMER = 'CUSTOMER',
  PROVIDER = 'PROVIDER',
  ADMIN = 'ADMIN',
}

export enum UserStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
}

export enum VerificationStatus {
  PENDING = 'PENDING',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
}

export enum BookingType {
  INSTANT = 'INSTANT',
  SCHEDULED = 'SCHEDULED',
}

export enum PricingType {
  FIXED = 'FIXED',
  QUOTATION = 'QUOTATION',
}

export enum PaymentMethod {
  CASH = 'CASH',
  ONLINE = 'ONLINE',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  FAILED = 'FAILED',
  REFUND_PENDING = 'REFUND_PENDING',
  REFUNDED = 'REFUNDED',
  DISPUTED = 'DISPUTED',
}

export enum BookingStatus {
  REQUESTED = 'REQUESTED',
  MATCHING = 'MATCHING',
  SCHEDULED = 'SCHEDULED',
  QUOTATION_OPEN = 'QUOTATION_OPEN',
  QUOTES_RECEIVED = 'QUOTES_RECEIVED',
  QUOTE_ACCEPTED = 'QUOTE_ACCEPTED',
  ACCEPTED = 'ACCEPTED',
  PROVIDER_EN_ROUTE = 'PROVIDER_EN_ROUTE',
  ARRIVED = 'ARRIVED',
  IN_PROGRESS = 'IN_PROGRESS',
  REVISION_PENDING = 'REVISION_PENDING',
  COMPLETED = 'COMPLETED',
  PAYMENT_CONFIRMED = 'PAYMENT_CONFIRMED',
  CLOSED = 'CLOSED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
  NO_PROVIDER_FOUND = 'NO_PROVIDER_FOUND',
  REJECTED = 'REJECTED',
  DISPUTED = 'DISPUTED',
}

export enum OfferStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
}

export enum QuotationStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
}

export enum TicketStatus {
  OPEN = 'OPEN',
  IN_REVIEW = 'IN_REVIEW',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
}

export const BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  [BookingStatus.REQUESTED]: [
    BookingStatus.MATCHING,
    BookingStatus.SCHEDULED,
    BookingStatus.QUOTATION_OPEN,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.MATCHING]: [
    BookingStatus.ACCEPTED,
    BookingStatus.NO_PROVIDER_FOUND,
    BookingStatus.EXPIRED,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.SCHEDULED]: [
    BookingStatus.ACCEPTED,
    BookingStatus.PROVIDER_EN_ROUTE,
    BookingStatus.CANCELLED,
    BookingStatus.EXPIRED,
  ],
  [BookingStatus.QUOTATION_OPEN]: [
    BookingStatus.QUOTES_RECEIVED,
    BookingStatus.EXPIRED,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.QUOTES_RECEIVED]: [
    BookingStatus.QUOTE_ACCEPTED,
    BookingStatus.EXPIRED,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.QUOTE_ACCEPTED]: [
    BookingStatus.ACCEPTED,
    BookingStatus.SCHEDULED,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.ACCEPTED]: [
    BookingStatus.PROVIDER_EN_ROUTE,
    BookingStatus.ARRIVED,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.PROVIDER_EN_ROUTE]: [
    BookingStatus.ARRIVED,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.ARRIVED]: [
    BookingStatus.IN_PROGRESS,
    BookingStatus.CANCELLED,
    BookingStatus.DISPUTED,
  ],
  [BookingStatus.IN_PROGRESS]: [
    BookingStatus.REVISION_PENDING,
    BookingStatus.COMPLETED,
    BookingStatus.DISPUTED,
  ],
  [BookingStatus.REVISION_PENDING]: [
    BookingStatus.IN_PROGRESS,
    BookingStatus.DISPUTED,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.COMPLETED]: [
    BookingStatus.PAYMENT_CONFIRMED,
    BookingStatus.DISPUTED,
  ],
  [BookingStatus.PAYMENT_CONFIRMED]: [
    BookingStatus.CLOSED,
    BookingStatus.DISPUTED,
  ],
  [BookingStatus.CLOSED]: [],
  [BookingStatus.CANCELLED]: [],
  [BookingStatus.EXPIRED]: [],
  [BookingStatus.NO_PROVIDER_FOUND]: [BookingStatus.ACCEPTED, BookingStatus.CANCELLED],
  [BookingStatus.REJECTED]: [],
  [BookingStatus.DISPUTED]: [BookingStatus.PAYMENT_CONFIRMED, BookingStatus.CLOSED, BookingStatus.CANCELLED],
};

export const PLATFORM_CONSTANTS = {
  API_PREFIX: '/api/v1',
  DEFAULT_TIMEZONE: 'Asia/Kolkata',
  CASH_COMMISSION_MIN_LEDGER_PAISE: -50000,
  OFFER_BATCH_SIZE: 5,
  OFFER_TTL_SECONDS: 45,
  SCHEDULED_BUFFER_MINUTES: 45,
  DEFAULT_COMMISSION_PERCENT: 15,
  DEFAULT_LATE_CANCEL_FEE_PAISE: 5000,
} as const;

export const SOCKET_EVENTS = {
  JOIN_BOOKING: 'booking:join',
  LEAVE_BOOKING: 'booking:leave',
  BOOKING_UPDATED: 'booking:updated',
  BOOKING_ASSIGNED: 'booking:assigned',
  OFFER_NEW: 'offer:new',
  OFFER_EXPIRED: 'offer:expired',
  OFFER_CLAIMED: 'offer:claimed',
  PROVIDER_LOCATION_UPDATE: 'provider:location:update',
  PROVIDER_LOCATION_BROADCAST: 'provider:location:broadcast',
  EXTRA_WORK_REQUESTED: 'booking:extra_work:requested',
  EXTRA_WORK_RESPONDED: 'booking:extra_work:responded',
} as const;

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface AuthUserDto {
  id: string;
  name: string | null;
  phone: string;
  email: string | null;
  role: UserRole;
  profileImageKey: string | null;
}

export interface AuthTokensDto {
  accessToken: string;
  refreshToken: string;
  user: AuthUserDto;
}

export interface ServiceZoneDto {
  id: string;
  name: string;
  city: string;
  state: string;
  isActive: boolean;
  centerLat: number;
  centerLng: number;
  defaultRadiusKm: number;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  commissionPercent: number;
  isActive: boolean;
  sortOrder?: number;
}

export interface ServiceDto {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  pricingType: PricingType;
  basePricePaise: number;
  inspectionFeePaise: number;
  estimatedMinutes: number;
  isActive: boolean;
  category?: CategoryDto;
}

export interface ProviderSummaryDto {
  id: string;
  userId: string;
  name: string;
  verificationStatus: VerificationStatus;
  isOnline: boolean;
  rating: number;
  totalRatings?: number;
  completedJobs: number;
  ledgerBalancePaise: number;
  distanceKm?: number;
  latitude?: number | null;
  longitude?: number | null;
  phone?: string;
  user?: {
    id: string;
    name: string | null;
    phone?: string;
    profileImageKey?: string | null;
  };
}

export interface AddressDto {
  id: string;
  userId: string;
  label: string;
  fullText: string;
  landmark: string | null;
  latitude: number;
  longitude: number;
  isDefault: boolean;
  createdAt: string;
}

export interface BookingEventDto {
  id: string;
  bookingId: string;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  actorId: string | null;
  actorRole: UserRole | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface QuotationDto {
  id: string;
  bookingId: string;
  providerId: string;
  labourPaise: number;
  materialPaise: number;
  totalPaise: number;
  estimatedMinutes: number;
  exclusions: string | null;
  status: QuotationStatus;
  expiresAt: string;
  createdAt: string;
  provider?: ProviderSummaryDto;
}

export interface ReviewDto {
  id: string;
  bookingId: string;
  customerId: string;
  providerId: string;
  rating: number;
  comment: string | null;
  createdAt: string;
}

export interface BookingDto {
  id: string;
  customerId: string;
  providerId: string | null;
  cityId: string;
  categoryId: string;
  serviceId: string;
  bookingType: BookingType;
  pricingType: PricingType;
  scheduledAt: string | null;
  estimatedMinutes?: number;
  customerAddress: string;
  latitude: number;
  longitude: number;
  description: string | null;
  photoKeys?: string[];
  startOtp?: string;
  quotedAmountPaise: number | null;
  extraWorkAmountPaise: number | null;
  extraWorkDescription: string | null;
  finalAmountPaise: number | null;
  platformCommissionPaise: number | null;
  cancellationFeePaise?: number;
  cancelledBy?: UserRole | null;
  cancellationReason?: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  createdAt: string;
  updatedAt?: string;
  completedAt?: string | null;
  service?: ServiceDto;
  category?: CategoryDto;
  city?: ServiceZoneDto;
  provider?: ProviderSummaryDto | null;
  events?: BookingEventDto[];
  quotations?: QuotationDto[];
  review?: ReviewDto | null;
}

export interface SupportTicketDto {
  id: string;
  bookingId: string | null;
  reporterId: string;
  subject: string;
  message: string;
  status: TicketStatus;
  resolution: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentOrderDto {
  orderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
  bookingId: string;
  mock?: boolean;
  checkoutUrl?: string;
}

export interface PaymentRecordDto {
  id: string;
  bookingId: string;
  method: PaymentMethod;
  amountPaise: number;
  status: PaymentStatus;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface ProviderLocationBroadcastPayload {
  bookingId: string;
  providerId: string;
  latitude: number;
  longitude: number;
  updatedAt?: string;
}
