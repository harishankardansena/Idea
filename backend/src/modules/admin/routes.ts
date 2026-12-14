import { Router } from 'express';
import { UserRole } from '@chs/shared';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/roles';
import { validate } from '../../middleware/validation';
import { asyncHandler } from '../../utils/asyncHandler';
import * as controller from './controller';
import {
  adminUpdateBookingBodySchema,
  assignBookingBodySchema,
  createSupportTicketBodySchema,
  idParamSchema,
  listBookingsQuerySchema,
  listProvidersQuerySchema,
  listTicketsQuerySchema,
  listTransactionsQuerySchema,
  listUsersQuerySchema,
  paginationQuerySchema,
  updateCommissionBodySchema,
  updateTicketBodySchema,
  updateUserStatusBodySchema,
  upsertCommissionBodySchema,
  verifyProviderBodySchema,
} from './validator';

export const adminRouter = Router();
adminRouter.use(authenticate, requireRole(UserRole.ADMIN));

adminRouter.get('/dashboard', asyncHandler(controller.dashboardHandler));

adminRouter.get(
  '/users',
  validate({ query: listUsersQuerySchema }),
  asyncHandler(controller.listUsersHandler),
);

adminRouter.patch(
  '/users/:id/status',
  validate({ params: idParamSchema, body: updateUserStatusBodySchema }),
  asyncHandler(controller.updateUserStatusHandler),
);

adminRouter.get(
  '/providers',
  validate({ query: listProvidersQuerySchema }),
  asyncHandler(controller.listProvidersHandler),
);

adminRouter.patch(
  '/providers/:id/verify',
  validate({ params: idParamSchema, body: verifyProviderBodySchema }),
  asyncHandler(controller.verifyProviderHandler),
);

adminRouter.get(
  '/bookings',
  validate({ query: listBookingsQuerySchema }),
  asyncHandler(controller.listBookingsHandler),
);

adminRouter.patch(
  '/bookings/:id',
  validate({ params: idParamSchema, body: adminUpdateBookingBodySchema }),
  asyncHandler(controller.updateBookingHandler),
);

adminRouter.post(
  '/bookings/:id/assign',
  validate({ params: idParamSchema, body: assignBookingBodySchema }),
  asyncHandler(controller.assignBookingHandler),
);

adminRouter.get('/commissions', asyncHandler(controller.listCommissionsHandler));
adminRouter.post(
  '/commissions',
  validate({ body: upsertCommissionBodySchema }),
  asyncHandler(controller.upsertCommissionHandler),
);
adminRouter.patch(
  '/commissions/:id',
  validate({ params: idParamSchema, body: updateCommissionBodySchema }),
  asyncHandler(controller.updateCommissionHandler),
);
adminRouter.delete(
  '/commissions/:id',
  validate({ params: idParamSchema }),
  asyncHandler(controller.resetCommissionHandler),
);

adminRouter.get(
  '/transactions',
  validate({ query: listTransactionsQuerySchema }),
  asyncHandler(controller.listTransactionsHandler),
);

adminRouter.get(
  '/support-tickets',
  validate({ query: listTicketsQuerySchema }),
  asyncHandler(controller.listSupportTicketsHandler),
);

adminRouter.patch(
  '/support-tickets/:id',
  validate({ params: idParamSchema, body: updateTicketBodySchema }),
  asyncHandler(controller.updateSupportTicketHandler),
);

adminRouter.get(
  '/audit-logs',
  validate({ query: paginationQuerySchema }),
  asyncHandler(controller.listAuditLogsHandler),
);

export const supportRouter = Router();
supportRouter.use(authenticate);

supportRouter.post(
  '/tickets',
  requireRole(UserRole.CUSTOMER, UserRole.PROVIDER, UserRole.ADMIN),
  validate({ body: createSupportTicketBodySchema }),
  asyncHandler(controller.createSupportTicketHandler),
);

supportRouter.get('/tickets', asyncHandler(controller.listMySupportTicketsHandler));
