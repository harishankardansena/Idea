import { Router } from 'express';
import { UserRole } from '@chs/shared';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/roles';
import { validate } from '../../middleware/validation';
import { asyncHandler } from '../../utils/asyncHandler';
import * as controller from './controller';
import {
  createOrderBodySchema,
  paymentHistoryQuerySchema,
  verifyPaymentBodySchema,
} from './validator';

export const paymentsRouter = Router();

paymentsRouter.post('/webhook', asyncHandler(controller.webhookHandler));

paymentsRouter.get('/checkout/:orderId', asyncHandler(controller.hostedCheckoutHandler));

paymentsRouter.post('/checkout/complete', asyncHandler(controller.completeHostedCheckoutHandler));

paymentsRouter.post(
  '/create-order',
  authenticate,
  requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
  validate({ body: createOrderBodySchema }),
  asyncHandler(controller.createOrderHandler),
);

paymentsRouter.post(
  '/verify',
  authenticate,
  requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
  validate({ body: verifyPaymentBodySchema }),
  asyncHandler(controller.verifyPaymentHandler),
);

paymentsRouter.get(
  '/history',
  authenticate,
  validate({ query: paymentHistoryQuerySchema }),
  asyncHandler(controller.paymentHistoryHandler),
);
