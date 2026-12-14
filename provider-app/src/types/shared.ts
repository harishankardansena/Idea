// Local mirror of packages/shared/src/* + provider-specific API DTOs
// Kept self-contained so Expo Metro has zero monorepo hoisting issues on Windows.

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

export enum LedgerEntryType {
  CASH_COMMISSION_DEBIT = 'CASH_COMMISSION_DEBIT',
  ONLINE_EARNING_CREDIT = 'ONLINE_EARNING_CREDIT',
  PAYOUT_DEBIT = 'PAYOUT_DEBIT',
  ADJUSTMENT = 'ADJUSTMENT',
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
  /** Max negative balance (-500 INR = -50000 paise) before cash jobs are paused */
  CASH_COMMISSION_MIN_LEDGER_PAISE: -50000,
  /** Number of providers notified per instant matching batch */
  OFFER_BATCH_SIZE: 5,
  /** Seconds before an instant offer batch expires and expands */
  OFFER_TTL_SECONDS: 45,
  /** Travel-time buffer in minutes around scheduled bookings */
  SCHEDULED_BUFFER_MINUTES: 45,
  /** Default platform commission percentage */
  DEFAULT_COMMISSION_PERCENT: 15,
  /** Default cancellation fee after provider acceptance (INR 50 = 5000 paise) */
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
}

export interface ProviderSummaryDto {
  id: string;
  userId: string;
  name: string;
  verificationStatus: VerificationStatus;
  isOnline: boolean;
  rating: number;
  completedJobs: number;
  ledgerBalancePaise: number;
  distanceKm?: number;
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
  extraWorkAmountPaise?: number | null;
  extraWorkDescription?: string | null;
  finalAmountPaise: number | null;
  platformCommissionPaise: number | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  createdAt: string;
  completedAt?: string | null;
  // Expanded optional relations returned by detail endpoints
  customer?: {
    id: string;
    name: string | null;
    phone?: string;
  };
  service?: ServiceDto;
  category?: CategoryDto;
}

export interface ProviderAvailabilitySlot {
  dayOfWeek: number; // 0 (Sunday) - 6 (Saturday)
  startTime: string; // "09:00"
  endTime: string; // "20:00"
  isActive: boolean;
}

export interface ProviderDocumentDto {
  id: string;
  docType: string;
  r2ObjectKey: string;
  status: VerificationStatus;
  notes?: string | null;
  createdAt: string;
}

export interface ProviderProfileDto {
  id: string;
  userId: string;
  activeCityId: string;
  activeCity?: ServiceZoneDto;
  skills: string[];
  experienceYears: number;
  verificationStatus: VerificationStatus;
  rejectionReason?: string | null;
  maxRadiusKm: number;
  latitude: number | null;
  longitude: number | null;
  isOnline: boolean;
  currentBookingId: string | null;
  rating: number;
  totalRatings: number;
  completedJobs: number;
  ledgerBalancePaise: number;
  payoutAccountReference?: string | null;
  user?: AuthUserDto;
  categories?: Array<{ categoryId: string; category?: CategoryDto }>;
  documents?: ProviderDocumentDto[];
  availability?: ProviderAvailabilitySlot[];
}

export interface BookingOfferDto {
  id: string;
  bookingId: string;
  providerId: string;
  batchNumber: number;
  status: OfferStatus;
  expiresAt: string;
  createdAt: string;
  distanceKm?: number;
  booking: BookingDto;
}

export interface CommissionLedgerEntryDto {
  id: string;
  bookingId: string | null;
  entryType: LedgerEntryType;
  amountPaise: number;
  description: string;
  createdAt: string;
}

export interface PayoutDto {
  id: string;
  amountPaise: number;
  status: 'PENDING' | 'PROCESSED' | 'FAILED' | string;
  reference: string | null;
  processedAt: string | null;
  createdAt: string;
}

export interface ProviderEarningsDto {
  todayEarningsPaise: number;
  totalEarningsPaise: number;
  totalCommissionPaise: number;
  cashDuesPaise: number;
  payoutDuePaise: number;
  ledgerBalancePaise: number;
  completedJobs: number;
  rating: number;
  recentBookings: BookingDto[];
  ledgerEntries: CommissionLedgerEntryDto[];
}

export interface PresignedUploadResponse {
  uploadUrl: string;
  r2ObjectKey: string;
  document?: ProviderDocumentDto;
}
