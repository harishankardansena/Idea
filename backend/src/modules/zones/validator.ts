import { z } from 'zod';

export const zoneIdParamSchema = z.object({
  id: z.string().uuid('Invalid zone ID'),
});

export const createZoneBodySchema = z.object({
  name: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80).default('Chhattisgarh'),
  isActive: z.boolean().default(false),
  centerLat: z.number().min(-90).max(90),
  centerLng: z.number().min(-180).max(180),
  defaultRadiusKm: z.number().positive().max(100).default(12),
  polygonGeoJson: z.unknown().optional(),
});

export const updateZoneBodySchema = createZoneBodySchema.partial();
