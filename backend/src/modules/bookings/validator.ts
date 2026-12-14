import { z } from 'zod';
import { BookingStatus, BookingType, PaymentMethod } from '@chs/shared';

export const bookingIdParamSchema = z.object({
  id: z.string().uuid('Invalid booking ID'),
});

export const createBookingBodySchema = z
  .object({
    cityId: z.string().uuid('Invalid city/zone ID'),
    categoryId: z.string().uuid('Invalid category ID'),
    serviceId: z.string().uuid('Invalid service ID'),
    bookingType: z.nativeEnum(BookingType),
    scheduledAt: z
      .string()
      .datetime({ offset: true })
      .nullish()
      .transform((val) => val ?? undefined),
    customerAddress: z.string().trim().min(5).max(400),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    description: z.string().trim().max(1000).optional(),
    photoKeys: z.array(z.string().trim().min(1).max(300)).max(6).default([]),
    paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.CASH),
  })
  .superRefine((data, ctx) => {
    if (data.bookingType === BookingType.SCHEDULED && !data.scheduledAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scheduledAt'],
        message: 'scheduledAt is required for SCHEDULED bookings',
      });
    }
  });

export const listBookingsQuerySchema = z.object({
  status: z.nativeEnum(BookingStatus).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export const cancelBookingBodySchema = z.object({
  reason: z.string().trim().min(2).max(300).optional(),
});

export const startBookingBodySchema = z.object({
  otp: z.string().trim().length(4, 'Start OTP must be 4 digits'),
});

export const extraWorkBodySchema = z.object({
  extraWorkAmountPaise: z.number().int().positive('Extra work amount must be positive'),
  extraWorkDescription: z.string().trim().min(3).max(500),
});

export const respondExtraWorkBodySchema = z.object({
  approved: z.boolean(),
});

export const completeBookingBodySchema = z.object({
  finalAmountPaise: z.number().int().min(0).optional(),
});

export const reviewBookingBodySchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(600).optional(),
});
