import { z } from 'zod';

export const offerIdParamSchema = z.object({
  offerId: z.string().uuid('Invalid offer ID'),
});
