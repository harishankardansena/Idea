import crypto from 'node:crypto';
import { BOOKING_TRANSITIONS, BookingStatus, PLATFORM_CONSTANTS } from '@chs/shared';
import { AppError } from '../middleware/errorHandler';

export const ACTIVE_PROVIDER_JOB_STATUSES: BookingStatus[] = [
  BookingStatus.ACCEPTED,
  BookingStatus.PROVIDER_EN_ROUTE,
  BookingStatus.ARRIVED,
  BookingStatus.IN_PROGRESS,
  BookingStatus.REVISION_PENDING,
];

export const SCHEDULED_CONFLICT_STATUSES: BookingStatus[] = [
  BookingStatus.SCHEDULED,
  BookingStatus.ACCEPTED,
  BookingStatus.PROVIDER_EN_ROUTE,
  BookingStatus.ARRIVED,
  BookingStatus.IN_PROGRESS,
  BookingStatus.REVISION_PENDING,
];

export function canTransitionBookingStatus(from: BookingStatus, to: BookingStatus): boolean {
  const allowed = BOOKING_TRANSITIONS[from] ?? [];
  return allowed.includes(to);
}

export function assertValidBookingTransition(from: BookingStatus, to: BookingStatus): void {
  if (!canTransitionBookingStatus(from, to)) {
    throw new AppError(
      400,
      'INVALID_STATUS_TRANSITION',
      `Cannot transition booking from ${from} to ${to}`,
      { from, to, allowed: BOOKING_TRANSITIONS[from] ?? [] },
    );
  }
}

export function calculateCommissionAndPayout(
  amountPaise: number,
  commissionPercent: number,
): { platformCommissionPaise: number; providerNetPaise: number } {
  if (!Number.isFinite(amountPaise) || amountPaise < 0) {
    throw new AppError(400, 'INVALID_AMOUNT', 'Amount must be a non-negative integer');
  }
  if (!Number.isFinite(commissionPercent) || commissionPercent < 0 || commissionPercent > 100) {
    throw new AppError(400, 'INVALID_COMMISSION', 'Commission percent must be between 0 and 100');
  }

  const platformCommissionPaise = Math.round((amountPaise * commissionPercent) / 100);
  const providerNetPaise = amountPaise - platformCommissionPaise;

  return { platformCommissionPaise, providerNetPaise };
}

export function calculateCashLedgerImpact(
  amountPaise: number,
  commissionPercent: number,
): {
  platformCommissionPaise: number;
  ledgerDeltaPaise: number;
} {
  const { platformCommissionPaise } = calculateCommissionAndPayout(amountPaise, commissionPercent);
  return {
    platformCommissionPaise,
    ledgerDeltaPaise: -platformCommissionPaise,
  };
}

export function isProviderEligibleForCashJob(ledgerBalancePaise: number): boolean {
  return ledgerBalancePaise >= PLATFORM_CONSTANTS.CASH_COMMISSION_MIN_LEDGER_PAISE;
}

export function generateStartOtp(): string {
  return crypto.randomInt(1000, 10000).toString();
}

/**
 * Checks whether two scheduled intervals overlap considering a travel buffer on both sides.
 */
export function intervalsOverlap(
  startA: Date,
  durationMinutesA: number,
  startB: Date,
  durationMinutesB: number,
  bufferMinutes: number = PLATFORM_CONSTANTS.SCHEDULED_BUFFER_MINUTES,
): boolean {
  const aStartMs = startA.getTime() - bufferMinutes * 60 * 1000;
  const aEndMs = startA.getTime() + durationMinutesA * 60 * 1000 + bufferMinutes * 60 * 1000;

  const bStartMs = startB.getTime();
  const bEndMs = startB.getTime() + durationMinutesB * 60 * 1000;

  return aStartMs < bEndMs && bStartMs < aEndMs;
}
