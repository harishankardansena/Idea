import { z } from 'zod';

export const providerIdParamSchema = z.object({
  id: z.string().uuid('Invalid provider ID'),
});

export const registerProviderBodySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  activeCityId: z.string().uuid('Invalid city/zone ID'),
  categoryIds: z.array(z.string().uuid()).min(1, 'Select at least one category'),
  skills: z.array(z.string().trim().min(1).max(60)).default([]),
  experienceYears: z.number().int().min(0).max(60).default(0),
  maxRadiusKm: z.number().positive().max(50).default(10),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  payoutAccountReference: z.string().trim().max(120).optional(),
});

export const uploadDocumentBodySchema = z.object({
  docType: z.enum([
    'AADHAAR',
    'PAN',
    'DRIVING_LICENCE',
    'CERTIFICATE',
    'SELFIE',
    'POLICE_VERIFICATION',
    'COMPLETION',
    'OTHER',
  ]),
  fileName: z.string().trim().min(1).max(150).optional(),
  contentType: z.string().trim().min(3).max(100).default('image/jpeg'),
  notes: z.string().trim().max(300).optional(),
});

export const updateAvailabilityBodySchema = z.object({
  isOnline: z.boolean().optional(),
  maxRadiusKm: z.number().positive().max(50).optional(),
  pushToken: z.string().trim().min(5).max(300).optional(),
  schedule: z
    .array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
        endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
        isActive: z.boolean().default(true),
      }),
    )
    .optional(),
});

export const updateLocationBodySchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const nearbyProvidersQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  categoryId: z.string().uuid().optional(),
  cityId: z.string().uuid().optional(),
  radiusKm: z.coerce.number().positive().max(50).default(12),
});
