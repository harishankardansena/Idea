import { describe, expect, it } from 'vitest';
import { BOOKING_TRANSITIONS, BookingStatus } from '@chs/shared';
import { AppError } from '../src/middleware/errorHandler';
import {
  assertValidBookingTransition,
  canTransitionBookingStatus,
  intervalsOverlap,
} from '../src/utils/bookingUtils';

describe('BOOKING_TRANSITIONS state machine', () => {
  it('allows valid instant fixed booking lifecycle transitions', () => {
    const happyPath: BookingStatus[] = [
      BookingStatus.REQUESTED,
      BookingStatus.MATCHING,
      BookingStatus.ACCEPTED,
      BookingStatus.PROVIDER_EN_ROUTE,
      BookingStatus.ARRIVED,
      BookingStatus.IN_PROGRESS,
      BookingStatus.COMPLETED,
      BookingStatus.PAYMENT_CONFIRMED,
      BookingStatus.CLOSED,
    ];

    for (let i = 0; i < happyPath.length - 1; i += 1) {
      expect(canTransitionBookingStatus(happyPath[i], happyPath[i + 1])).toBe(true);
      expect(() => assertValidBookingTransition(happyPath[i], happyPath[i + 1])).not.toThrow();
    }
  });

  it('allows quotation and extra-work revision transitions', () => {
    expect(
      canTransitionBookingStatus(BookingStatus.REQUESTED, BookingStatus.QUOTATION_OPEN),
    ).toBe(true);
    expect(
      canTransitionBookingStatus(BookingStatus.QUOTATION_OPEN, BookingStatus.QUOTES_RECEIVED),
    ).toBe(true);
    expect(
      canTransitionBookingStatus(BookingStatus.QUOTES_RECEIVED, BookingStatus.QUOTE_ACCEPTED),
    ).toBe(true);
    expect(
      canTransitionBookingStatus(BookingStatus.QUOTE_ACCEPTED, BookingStatus.ACCEPTED),
    ).toBe(true);
    expect(
      canTransitionBookingStatus(BookingStatus.IN_PROGRESS, BookingStatus.REVISION_PENDING),
    ).toBe(true);
    expect(
      canTransitionBookingStatus(BookingStatus.REVISION_PENDING, BookingStatus.IN_PROGRESS),
    ).toBe(true);
  });

  it('rejects invalid transitions with AppError(INVALID_STATUS_TRANSITION)', () => {
    expect(canTransitionBookingStatus(BookingStatus.REQUESTED, BookingStatus.COMPLETED)).toBe(
      false,
    );
    expect(canTransitionBookingStatus(BookingStatus.ARRIVED, BookingStatus.COMPLETED)).toBe(false);
    expect(canTransitionBookingStatus(BookingStatus.MATCHING, BookingStatus.IN_PROGRESS)).toBe(
      false,
    );

    expect(() =>
      assertValidBookingTransition(BookingStatus.REQUESTED, BookingStatus.COMPLETED),
    ).toThrow(AppError);

    try {
      assertValidBookingTransition(BookingStatus.ARRIVED, BookingStatus.COMPLETED);
    } catch (err) {
      const appErr = err as AppError;
      expect(appErr.statusCode).toBe(400);
      expect(appErr.code).toBe('INVALID_STATUS_TRANSITION');
    }
  });

  it('treats terminal states as having zero outgoing transitions', () => {
    const terminals: BookingStatus[] = [
      BookingStatus.CLOSED,
      BookingStatus.CANCELLED,
      BookingStatus.EXPIRED,
      BookingStatus.REJECTED,
    ];

    for (const terminal of terminals) {
      expect(BOOKING_TRANSITIONS[terminal]).toEqual([]);
      expect(canTransitionBookingStatus(terminal, BookingStatus.REQUESTED)).toBe(false);
      expect(canTransitionBookingStatus(terminal, BookingStatus.CANCELLED)).toBe(false);
    }
  });

  it('detects scheduled booking overlaps with 45-minute travel buffer', () => {
    const existingStart = new Date('2026-12-15T10:00:00.000Z'); // 10:00 - 11:00

    // 11:15 starts within 45 min buffer after 11:00 -> overlaps
    expect(
      intervalsOverlap(existingStart, 60, new Date('2026-12-15T11:15:00.000Z'), 60, 45),
    ).toBe(true);

    // 11:45 starts exactly 45 min after 11:00 -> does not overlap
    expect(
      intervalsOverlap(existingStart, 60, new Date('2026-12-15T11:45:00.000Z'), 60, 45),
    ).toBe(false);

    // 08:30-09:30 ends 30 min before 10:00 -> within 45 min buffer -> overlaps
    expect(
      intervalsOverlap(existingStart, 60, new Date('2026-12-15T08:30:00.000Z'), 60, 45),
    ).toBe(true);

    // 08:00-09:00 ends 60 min before 10:00 -> does not overlap
    expect(
      intervalsOverlap(existingStart, 60, new Date('2026-12-15T08:00:00.000Z'), 60, 45),
    ).toBe(false);
  });
});
