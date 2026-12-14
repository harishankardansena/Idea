import { PLATFORM_CONSTANTS } from '@chs/shared';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: PLATFORM_CONSTANTS.DEFAULT_TIMEZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

const shortDateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: PLATFORM_CONSTANTS.DEFAULT_TIMEZONE,
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

/**
 * Formats an integer amount in paise to INR (e.g. 50000 -> "₹500", -25050 -> "-₹250.50").
 */
export function formatInrFromPaise(paise: number | null | undefined): string {
  if (paise === null || paise === undefined || Number.isNaN(paise)) {
    return '₹0';
  }
  const rupees = paise / 100;
  return inrFormatter.format(rupees);
}

/**
 * Formats an ISO timestamp in Asia/Kolkata timezone.
 */
export function formatDateTimeIst(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return dateTimeFormatter.format(date);
}

export function formatShortDateIst(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return shortDateFormatter.format(date);
}

export function shortId(id: string | null | undefined): string {
  if (!id) return '—';
  return id.length > 8 ? `${id.slice(0, 8)}…` : id;
}

/**
 * Normalizes API list responses that may come as `{ items, total }` or direct arrays.
 */
export function normalizeList<T>(payload: T[] | { items?: T[]; data?: T[]; rows?: T[] } | null | undefined): T[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.data)) return payload.data;
  if (Array.isArray(payload.rows)) return payload.rows;
  return [];
}
