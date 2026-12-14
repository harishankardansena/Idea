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
