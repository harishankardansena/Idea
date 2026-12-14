import { z } from 'zod';

export const bookingParamSchema = z.object({
  id: z.string().uuid('Invalid booking ID'),
});

export const quotationParamSchema = z.object({
  id: z.string().uuid('Invalid quotation ID'),
});

export const createQuotationBodySchema = z.object({
  labourPaise: z.number().int().positive('Labour amount must be positive'),
  materialPaise: z.number().int().min(0).default(0),
  estimatedMinutes: z.number().int().positive().max(1440),
  exclusions: z.string().trim().max(500).optional(),
  validForMinutes: z.number().int().min(15).max(10080).default(1440),
});
