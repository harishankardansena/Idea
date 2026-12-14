import { z } from 'zod';
import { PLATFORM_CONSTANTS, PricingType } from '@chs/shared';

export const idParamSchema = z.object({
  id: z.string().uuid('Invalid ID'),
});

export const servicesQuerySchema = z.object({
  categoryId: z.string().uuid().optional(),
  pricingType: z.nativeEnum(PricingType).optional(),
});

export const createCategoryBodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  icon: z.string().trim().max(120).nullable().optional(),
  commissionPercent: z
    .number()
    .min(0)
    .max(100)
    .default(PLATFORM_CONSTANTS.DEFAULT_COMMISSION_PERCENT),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const updateCategoryBodySchema = createCategoryBodySchema.partial();

export const createServiceBodySchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).nullable().optional(),
  pricingType: z.nativeEnum(PricingType).default(PricingType.FIXED),
  basePricePaise: z.number().int().min(0).default(0),
  inspectionFeePaise: z.number().int().min(0).default(9900),
  estimatedMinutes: z.number().int().positive().max(1440).default(60),
  isActive: z.boolean().default(true),
});

export const updateServiceBodySchema = createServiceBodySchema.partial();
