import { z } from 'zod';

export const createOrderBodySchema = z.object({
  bookingId: z.string().uuid('Invalid booking ID'),
});

export const verifyPaymentBodySchema = z.object({
  bookingId: z.string().uuid('Invalid booking ID'),
  razorpayOrderId: z.string().min(3),
  razorpayPaymentId: z.string().min(3),
  razorpaySignature: z.string().min(3),
});

export const paymentHistoryQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});
