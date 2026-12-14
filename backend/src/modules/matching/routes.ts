import { Router } from 'express';
import { UserRole } from '@chs/shared';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/roles';
import { validate } from '../../middleware/validation';
import { asyncHandler } from '../../utils/asyncHandler';
import * as controller from './controller';
import { offerIdParamSchema } from './validator';

export const offersRouter = Router();

offersRouter.use(authenticate, requireRole(UserRole.PROVIDER));

offersRouter.post(
  '/:offerId/accept',
  validate({ params: offerIdParamSchema }),
  asyncHandler(controller.acceptOfferHandler),
);

offersRouter.post(
  '/:offerId/reject',
  validate({ params: offerIdParamSchema }),
  asyncHandler(controller.rejectOfferHandler),
);
