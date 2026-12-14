import { Router } from 'express';
import { UserRole } from '@chs/shared';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/roles';
import { validate } from '../../middleware/validation';
import { asyncHandler } from '../../utils/asyncHandler';
import * as controller from './controller';
import {
  nearbyProvidersQuerySchema,
  providerIdParamSchema,
  registerProviderBodySchema,
  updateAvailabilityBodySchema,
  updateLocationBodySchema,
  uploadDocumentBodySchema,
} from './validator';

export const providersRouter = Router();

providersRouter.get(
  '/nearby',
  validate({ query: nearbyProvidersQuerySchema }),
  asyncHandler(controller.nearbyProvidersHandler),
);

providersRouter.post(
  '/register',
  authenticate,
  validate({ body: registerProviderBodySchema }),
  asyncHandler(controller.registerProviderHandler),
);

providersRouter.post(
  '/documents',
  authenticate,
  requireRole(UserRole.PROVIDER),
  validate({ body: uploadDocumentBodySchema }),
  asyncHandler(controller.uploadDocumentHandler),
);

providersRouter.get(
  '/profile',
  authenticate,
  requireRole(UserRole.PROVIDER),
  asyncHandler(controller.getProfileHandler),
);

providersRouter.patch(
  '/availability',
  authenticate,
  requireRole(UserRole.PROVIDER),
  validate({ body: updateAvailabilityBodySchema }),
  asyncHandler(controller.updateAvailabilityHandler),
);

providersRouter.patch(
  '/location',
  authenticate,
  requireRole(UserRole.PROVIDER),
  validate({ body: updateLocationBodySchema }),
  asyncHandler(controller.updateLocationHandler),
);

providersRouter.get(
  '/requests',
  authenticate,
  requireRole(UserRole.PROVIDER),
  asyncHandler(controller.getRequestsHandler),
);

providersRouter.get(
  '/earnings',
  authenticate,
  requireRole(UserRole.PROVIDER),
  asyncHandler(controller.getEarningsHandler),
);

providersRouter.get(
  '/payouts',
  authenticate,
  requireRole(UserRole.PROVIDER),
  asyncHandler(controller.getPayoutsHandler),
);

providersRouter.get(
  '/:id',
  validate({ params: providerIdParamSchema }),
  asyncHandler(controller.getProviderByIdHandler),
);
