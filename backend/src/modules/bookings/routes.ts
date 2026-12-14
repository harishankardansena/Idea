import { Router } from 'express';
import { UserRole } from '@chs/shared';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/roles';
import { validate } from '../../middleware/validation';
import { asyncHandler } from '../../utils/asyncHandler';
import * as controller from './controller';
import {
  bookingIdParamSchema,
  cancelBookingBodySchema,
  completeBookingBodySchema,
  createBookingBodySchema,
  extraWorkBodySchema,
  listBookingsQuerySchema,
  respondExtraWorkBodySchema,
  reviewBookingBodySchema,
  startBookingBodySchema,
} from './validator';

export const bookingsRouter = Router();

bookingsRouter.use(authenticate);

bookingsRouter.post(
  '/',
  requireRole(UserRole.CUSTOMER),
  validate({ body: createBookingBodySchema }),
  asyncHandler(controller.createBookingHandler),
);

bookingsRouter.get(
  '/',
  validate({ query: listBookingsQuerySchema }),
  asyncHandler(controller.listBookingsHandler),
);

bookingsRouter.get(
  '/:id',
  validate({ params: bookingIdParamSchema }),
  asyncHandler(controller.getBookingByIdHandler),
);

bookingsRouter.post(
  '/:id/cancel',
  validate({ params: bookingIdParamSchema, body: cancelBookingBodySchema }),
  asyncHandler(controller.cancelBookingHandler),
);

bookingsRouter.post(
  '/:id/en-route',
  requireRole(UserRole.PROVIDER),
  validate({ params: bookingIdParamSchema }),
  asyncHandler(controller.enRouteBookingHandler),
);

bookingsRouter.post(
  '/:id/arrived',
  requireRole(UserRole.PROVIDER),
  validate({ params: bookingIdParamSchema }),
  asyncHandler(controller.arrivedBookingHandler),
);

bookingsRouter.post(
  '/:id/start',
  requireRole(UserRole.PROVIDER),
  validate({ params: bookingIdParamSchema, body: startBookingBodySchema }),
  asyncHandler(controller.startBookingHandler),
);

bookingsRouter.post(
  '/:id/extra-work',
  requireRole(UserRole.PROVIDER),
  validate({ params: bookingIdParamSchema, body: extraWorkBodySchema }),
  asyncHandler(controller.extraWorkHandler),
);

bookingsRouter.post(
  '/:id/extra-work/respond',
  requireRole(UserRole.CUSTOMER),
  validate({ params: bookingIdParamSchema, body: respondExtraWorkBodySchema }),
  asyncHandler(controller.respondExtraWorkHandler),
);

bookingsRouter.post(
  '/:id/complete',
  requireRole(UserRole.PROVIDER),
  validate({ params: bookingIdParamSchema, body: completeBookingBodySchema }),
  asyncHandler(controller.completeBookingHandler),
);

bookingsRouter.post(
  '/:id/confirm-completion',
  requireRole(UserRole.CUSTOMER),
  validate({ params: bookingIdParamSchema }),
  asyncHandler(controller.confirmCompletionHandler),
);

bookingsRouter.post(
  '/:id/review',
  requireRole(UserRole.CUSTOMER),
  validate({ params: bookingIdParamSchema, body: reviewBookingBodySchema }),
  asyncHandler(controller.reviewBookingHandler),
);
