import { Router } from 'express';
import { UserRole } from '@chs/shared';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/roles';
import { validate } from '../../middleware/validation';
import { asyncHandler } from '../../utils/asyncHandler';
import * as controller from './controller';
import {
  bookingParamSchema,
  createQuotationBodySchema,
  quotationParamSchema,
} from './validator';

export const bookingQuotationsRouter = Router();
bookingQuotationsRouter.use(authenticate);

bookingQuotationsRouter.post(
  '/:id/quotations',
  requireRole(UserRole.PROVIDER),
  validate({ params: bookingParamSchema, body: createQuotationBodySchema }),
  asyncHandler(controller.createQuotationHandler),
);

bookingQuotationsRouter.get(
  '/:id/quotations',
  validate({ params: bookingParamSchema }),
  asyncHandler(controller.listBookingQuotationsHandler),
);

export const quotationsRouter = Router();
quotationsRouter.use(authenticate, requireRole(UserRole.CUSTOMER));

quotationsRouter.post(
  '/:id/accept',
  validate({ params: quotationParamSchema }),
  asyncHandler(controller.acceptQuotationHandler),
);

quotationsRouter.post(
  '/:id/reject',
  validate({ params: quotationParamSchema }),
  asyncHandler(controller.rejectQuotationHandler),
);
