import { describe, expect, it } from 'vitest';
import { BookingType, PaymentMethod, UserRole, VerificationStatus } from '@chs/shared';
import {
  updateCommissionBodySchema,
  verifyProviderBodySchema,
} from '../src/modules/admin/validator';
import { sendOtpBodySchema, verifyOtpBodySchema } from '../src/modules/auth/validator';
import {
  createBookingBodySchema,
  extraWorkBodySchema,
  reviewBookingBodySchema,
  startBookingBodySchema,
} from '../src/modules/bookings/validator';
import { verifyPaymentBodySchema } from '../src/modules/payments/validator';
import { registerProviderBodySchema } from '../src/modules/providers/validator';
import { createQuotationBodySchema } from '../src/modules/quotations/validator';

const SAMPLE_UUID = '11111111-1111-4111-8111-111111111111';
const SAMPLE_UUID_2 = '22222222-2222-4222-8222-222222222222';
const SAMPLE_UUID_3 = '33333333-3333-4333-8333-333333333333';

describe('Zod request validators', () => {
  it('normalizes 10-digit Indian phone numbers in auth validators', () => {
    const parsed = sendOtpBodySchema.parse({ phone: '9876543210' });
    expect(parsed.phone).toBe('+919876543210');

    const otpParsed = verifyOtpBodySchema.parse({
      phone: '98765-43210',
      otp: '123456',
      role: UserRole.CUSTOMER,
    });
    expect(otpParsed.phone).toBe('+919876543210');
  });

  it('blocks ADMIN self-registration via OTP validator', () => {
    const result = verifyOtpBodySchema.safeParse({
      phone: '+919876543210',
      otp: '123456',
      role: UserRole.ADMIN,
    });
    expect(result.success).toBe(false);
  });

  it('validates createBookingBodySchema for INSTANT vs SCHEDULED', () => {
    const instantValid = createBookingBodySchema.safeParse({
      cityId: SAMPLE_UUID,
      categoryId: SAMPLE_UUID_2,
      serviceId: SAMPLE_UUID_3,
      bookingType: BookingType.INSTANT,
      customerAddress: 'Sector B, Civil Lines, Bilaspur',
      latitude: 22.0805,
      longitude: 82.1415,
      paymentMethod: PaymentMethod.CASH,
    });
    expect(instantValid.success).toBe(true);

    const scheduledMissingTime = createBookingBodySchema.safeParse({
      cityId: SAMPLE_UUID,
      categoryId: SAMPLE_UUID_2,
      serviceId: SAMPLE_UUID_3,
      bookingType: BookingType.SCHEDULED,
      customerAddress: 'Sector B, Civil Lines, Bilaspur',
      latitude: 22.0805,
      longitude: 82.1415,
    });
    expect(scheduledMissingTime.success).toBe(false);

    const scheduledValid = createBookingBodySchema.safeParse({
      cityId: SAMPLE_UUID,
      categoryId: SAMPLE_UUID_2,
      serviceId: SAMPLE_UUID_3,
      bookingType: BookingType.SCHEDULED,
      scheduledAt: '2026-12-20T10:30:00.000Z',
      customerAddress: 'Sector B, Civil Lines, Bilaspur',
      latitude: 22.0805,
      longitude: 82.1415,
    });
    expect(scheduledValid.success).toBe(true);
  });

  it('validates start OTP, extra work, and review schemas', () => {
    expect(startBookingBodySchema.safeParse({ otp: '1234' }).success).toBe(true);
    expect(startBookingBodySchema.safeParse({ otp: '12' }).success).toBe(false);

    expect(
      extraWorkBodySchema.safeParse({
        extraWorkAmountPaise: 25000,
        extraWorkDescription: 'Copper pipe extension 2m',
      }).success,
    ).toBe(true);
    expect(
      extraWorkBodySchema.safeParse({
        extraWorkAmountPaise: 0,
        extraWorkDescription: 'Free work',
      }).success,
    ).toBe(false);

    expect(reviewBookingBodySchema.safeParse({ rating: 5, comment: 'Great!' }).success).toBe(true);
    expect(reviewBookingBodySchema.safeParse({ rating: 6 }).success).toBe(false);
  });

  it('validates provider registration, quotation, payment, and admin schemas', () => {
    expect(
      registerProviderBodySchema.safeParse({
        activeCityId: SAMPLE_UUID,
        categoryIds: [SAMPLE_UUID_2],
        skills: ['AC Repair'],
        experienceYears: 4,
      }).success,
    ).toBe(true);

    expect(
      registerProviderBodySchema.safeParse({
        activeCityId: SAMPLE_UUID,
        categoryIds: [],
      }).success,
    ).toBe(false);

    expect(
      createQuotationBodySchema.safeParse({
        labourPaise: 50000,
        materialPaise: 15000,
        estimatedMinutes: 90,
      }).success,
    ).toBe(true);

    expect(
      verifyPaymentBodySchema.safeParse({
        bookingId: SAMPLE_UUID,
        razorpayOrderId: 'order_123',
        razorpayPaymentId: 'pay_123',
        razorpaySignature: 'sig_123',
      }).success,
    ).toBe(true);

    expect(
      verifyProviderBodySchema.safeParse({
        status: VerificationStatus.VERIFIED,
      }).success,
    ).toBe(true);

    expect(updateCommissionBodySchema.safeParse({ commissionPercent: 18 }).success).toBe(true);
    expect(updateCommissionBodySchema.safeParse({ commissionPercent: 120 }).success).toBe(false);
  });
});
