import { BookingStatus } from '@/types/shared';

export const COLORS = {
  primary: '#FF6B00',
  primaryDark: '#D95700',
  primarySoft: '#FFF3E8',
  secondary: '#111827',
  accent: '#0EA5E9',
  accentSoft: '#E0F2FE',
  success: '#16A34A',
  successSoft: '#DCFCE7',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  border: '#E2E8F0',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  white: '#FFFFFF',
} as const;

export const BILASPUR_DEFAULT = {
  city: 'Bilaspur',
  state: 'Chhattisgarh',
  name: 'Bilaspur Central',
  latitude: 22.0797,
  longitude: 82.1409,
  radiusKm: 12,
} as const;

export const LAUNCH_CATEGORY_FALLBACKS = [
  { slug: 'electrician', name: 'Electrician', icon: 'flash-outline' as const },
  { slug: 'plumber', name: 'Plumber', icon: 'water-outline' as const },
  { slug: 'ac-technician', name: 'AC Tech', icon: 'snow-outline' as const },
  { slug: 'carpenter', name: 'Carpenter', icon: 'hammer-outline' as const },
  { slug: 'appliance-repair', name: 'Appliance Repair', icon: 'tv-outline' as const },
  { slug: 'cleaning', name: 'Cleaning', icon: 'sparkles-outline' as const },
] as const;

export interface StatusMeta {
  label: string;
  bg: string;
  text: string;
  description: string;
}

export const BOOKING_STATUS_META: Record<BookingStatus, StatusMeta> = {
  [BookingStatus.REQUESTED]: {
    label: 'Requested',
    bg: COLORS.accentSoft,
    text: '#0369A1',
    description: 'Your booking request has been created.',
  },
  [BookingStatus.MATCHING]: {
    label: 'Finding Pro',
    bg: COLORS.warningSoft,
    text: '#B45309',
    description: 'Searching nearby verified professionals in Bilaspur...',
  },
  [BookingStatus.SCHEDULED]: {
    label: 'Scheduled',
    bg: COLORS.accentSoft,
    text: '#0369A1',
    description: 'Scheduled for your selected date and time slot.',
  },
  [BookingStatus.QUOTATION_OPEN]: {
    label: 'Awaiting Quotes',
    bg: COLORS.warningSoft,
    text: '#B45309',
    description: 'Nearby professionals are reviewing your job details.',
  },
  [BookingStatus.QUOTES_RECEIVED]: {
    label: 'Quotes Ready',
    bg: COLORS.primarySoft,
    text: COLORS.primaryDark,
    description: 'Compare estimates and accept a quotation.',
  },
  [BookingStatus.QUOTE_ACCEPTED]: {
    label: 'Quote Accepted',
    bg: COLORS.successSoft,
    text: COLORS.success,
    description: 'Quotation confirmed. Waiting for provider assignment.',
  },
  [BookingStatus.ACCEPTED]: {
    label: 'Assigned',
    bg: COLORS.successSoft,
    text: COLORS.success,
    description: 'A verified professional has accepted your job.',
  },
  [BookingStatus.PROVIDER_EN_ROUTE]: {
    label: 'On the Way',
    bg: COLORS.primarySoft,
    text: COLORS.primaryDark,
    description: 'Your professional is heading to your address.',
  },
  [BookingStatus.ARRIVED]: {
    label: 'Arrived',
    bg: COLORS.accentSoft,
    text: '#0369A1',
    description: 'Share your 4-digit Start OTP with the technician.',
  },
  [BookingStatus.IN_PROGRESS]: {
    label: 'Work in Progress',
    bg: COLORS.primarySoft,
    text: COLORS.primaryDark,
    description: 'Service is currently underway.',
  },
  [BookingStatus.REVISION_PENDING]: {
    label: 'Estimate Approval',
    bg: COLORS.warningSoft,
    text: '#B45309',
    description: 'Technician requested approval for additional work.',
  },
  [BookingStatus.COMPLETED]: {
    label: 'Completed',
    bg: COLORS.successSoft,
    text: COLORS.success,
    description: 'Work finished! Please confirm completion & payment.',
  },
  [BookingStatus.PAYMENT_CONFIRMED]: {
    label: 'Paid',
    bg: COLORS.successSoft,
    text: COLORS.success,
    description: 'Payment confirmed. Leave a rating for your technician!',
  },
  [BookingStatus.CLOSED]: {
    label: 'Closed',
    bg: COLORS.surfaceMuted,
    text: COLORS.textSecondary,
    description: 'Booking closed with 7-day CG Seva service warranty.',
  },
  [BookingStatus.CANCELLED]: {
    label: 'Cancelled',
    bg: COLORS.dangerSoft,
    text: COLORS.danger,
    description: 'This booking was cancelled.',
  },
  [BookingStatus.EXPIRED]: {
    label: 'Expired',
    bg: COLORS.surfaceMuted,
    text: COLORS.textSecondary,
    description: 'Request expired before a provider accepted.',
  },
  [BookingStatus.NO_PROVIDER_FOUND]: {
    label: 'No Pro Found',
    bg: COLORS.dangerSoft,
    text: COLORS.danger,
    description: 'No nearby professionals were available right now.',
  },
  [BookingStatus.REJECTED]: {
    label: 'Rejected',
    bg: COLORS.dangerSoft,
    text: COLORS.danger,
    description: 'The request could not be fulfilled.',
  },
  [BookingStatus.DISPUTED]: {
    label: 'Under Review',
    bg: COLORS.warningSoft,
    text: '#B45309',
    description: 'Our support team is reviewing this booking.',
  },
};

export const ACTIVE_BOOKING_STATUSES = new Set<BookingStatus>([
  BookingStatus.REQUESTED,
  BookingStatus.MATCHING,
  BookingStatus.SCHEDULED,
  BookingStatus.QUOTATION_OPEN,
  BookingStatus.QUOTES_RECEIVED,
  BookingStatus.QUOTE_ACCEPTED,
  BookingStatus.ACCEPTED,
  BookingStatus.PROVIDER_EN_ROUTE,
  BookingStatus.ARRIVED,
  BookingStatus.IN_PROGRESS,
  BookingStatus.REVISION_PENDING,
  BookingStatus.COMPLETED,
  BookingStatus.DISPUTED,
]);
