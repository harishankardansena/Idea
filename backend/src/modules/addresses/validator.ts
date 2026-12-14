import { z } from 'zod';

export const addressIdParamSchema = z.object({
  id: z.string().uuid('Invalid address ID'),
});

export const createAddressBodySchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  fullText: z.string().trim().min(5).max(400),
  landmark: z.string().trim().max(150).nullable().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  isDefault: z.boolean().default(false),
});

export const updateAddressBodySchema = createAddressBodySchema.partial();
