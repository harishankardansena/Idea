import { z } from 'zod';
import {
  BookingStatus,
  TicketStatus,
  UserRole,
  UserStatus,
  VerificationStatus,
} from '@chs/shared';

export const idParamSchema = z.object({
  id: z.string().uuid('Invalid ID'),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export const listUsersQuerySchema = paginationQuerySchema.extend({
  role: z.nativeEnum(UserRole).optional(),
  status: z.nativeEnum(UserStatus).optional(),
  search: z.string().trim().optional(),
});

export const updateUserStatusBodySchema = z.object({
  status: z.nativeEnum(UserStatus),
});

export const listProvidersQuerySchema = paginationQuerySchema.extend({
  verificationStatus: z.nativeEnum(VerificationStatus).optional(),
  cityId: z.string().uuid().optional(),
  isOnline: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const verifyProviderBodySchema = z.object({
  status: z.enum([VerificationStatus.VERIFIED, VerificationStatus.REJECTED]),
  rejectionReason: z.string().trim().max(400).optional(),
});

export const listBookingsQuerySchema = paginationQuerySchema.extend({
  status: z.nativeEnum(BookingStatus).optional(),
  cityId: z.string().uuid().optional(),
});

export const adminUpdateBookingBodySchema = z.object({
  bookingStatus: z.nativeEnum(BookingStatus).optional(),
  cancellationReason: z.string().trim().max(400).optional(),
  notes: z.string().trim().max(400).optional(),
});

export const assignBookingBodySchema = z.object({
  providerId: z.string().uuid('Invalid provider ID'),
});

export const upsertCommissionBodySchema = z.object({
  categoryId: z.string().uuid('Invalid category ID'),
  commissionPercent: z.number().min(0).max(100),
});

export const updateCommissionBodySchema = z.object({
  commissionPercent: z.number().min(0).max(100),
});

export const listTransactionsQuerySchema = paginationQuerySchema.extend({
  type: z.enum(['payments', 'ledger', 'payouts']).default('payments'),
});

export const listTicketsQuerySchema = paginationQuerySchema.extend({
  status: z.nativeEnum(TicketStatus).optional(),
});

export const updateTicketBodySchema = z.object({
  status: z.nativeEnum(TicketStatus),
  resolution: z.string().trim().max(1000).optional(),
});

export const createSupportTicketBodySchema = z.object({
  bookingId: z.string().uuid().optional(),
  subject: z.string().trim().min(3).max(150),
  message: z.string().trim().min(5).max(2000),
});
