import { BookingStatus, VerificationStatus } from '../types/shared';

export function formatRupeesFromPaise(paise: number | null | undefined, showSign = false): string {
  const safePaise = typeof paise === 'number' && Number.isFinite(paise) ? paise : 0;
  const rupees = Math.abs(safePaise) / 100;
  const formatted = rupees.toLocaleString('en-IN', {
    minimumFractionDigits: rupees % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });

  if (safePaise < 0) {
    return `-₹${formatted}`;
  }
  if (showSign && safePaise > 0) {
    return `+₹${formatted}`;
  }
  return `₹${formatted}`;
}

export function formatDateTimeIST(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return date.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function getSecondsRemaining(expiresAtIso: string): number {
  const diffMs = new Date(expiresAtIso).getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / 1000));
}

export function normalizeIndianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return `+${digits}`;
  }
  return null;
}

export function getVerificationBadgeStyle(status: VerificationStatus): {
  bg: string;
  text: string;
  border: string;
} {
  switch (status) {
    case VerificationStatus.VERIFIED:
      return { bg: '#DCFCE7', text: '#166534', border: '#86EFAC' };
    case VerificationStatus.REJECTED:
      return { bg: '#FEE2E2', text: '#991B1B', border: '#FCA5A5' };
    case VerificationStatus.PENDING:
    default:
      return { bg: '#FEF3C7', text: '#92400E', border: '#FCD34D' };
  }
}

export function getBookingStatusStyle(status: BookingStatus): {
  bg: string;
  text: string;
} {
  switch (status) {
    case BookingStatus.ACCEPTED:
    case BookingStatus.SCHEDULED:
    case BookingStatus.QUOTE_ACCEPTED:
      return { bg: '#DBEAFE', text: '#1E40AF' };
    case BookingStatus.PROVIDER_EN_ROUTE:
    case BookingStatus.ARRIVED:
      return { bg: '#E0E7FF', text: '#3730A3' };
    case BookingStatus.IN_PROGRESS:
      return { bg: '#FEF3C7', text: '#92400E' };
    case BookingStatus.REVISION_PENDING:
      return { bg: '#FFEDD5', text: '#9A3412' };
    case BookingStatus.COMPLETED:
    case BookingStatus.PAYMENT_CONFIRMED:
    case BookingStatus.CLOSED:
      return { bg: '#DCFCE7', text: '#166534' };
    case BookingStatus.CANCELLED:
    case BookingStatus.EXPIRED:
    case BookingStatus.REJECTED:
    case BookingStatus.DISPUTED:
      return { bg: '#FEE2E2', text: '#991B1B' };
    default:
      return { bg: '#F3F4F6', text: '#374151' };
  }
}
