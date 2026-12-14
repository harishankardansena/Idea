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
