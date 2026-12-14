import { Router } from 'express';
import { UserRole } from '@chs/shared';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/roles';
import { validate } from '../../middleware/validation';
import { asyncHandler } from '../../utils/asyncHandler';
import * as controller from './controller';
import { createZoneBodySchema, updateZoneBodySchema, zoneIdParamSchema } from './validator';

export const zonesPublicRouter = Router();
zonesPublicRouter.get('/active', asyncHandler(controller.listActiveZonesHandler));

export const zonesAdminRouter = Router();
zonesAdminRouter.use(authenticate, requireRole(UserRole.ADMIN));
zonesAdminRouter.get('/', asyncHandler(controller.listAllZonesHandler));
zonesAdminRouter.post(
  '/',
  validate({ body: createZoneBodySchema }),
  asyncHandler(controller.createZoneHandler),
);
zonesAdminRouter.patch(
  '/:id',
  validate({ params: zoneIdParamSchema, body: updateZoneBodySchema }),
  asyncHandler(controller.updateZoneHandler),
);
zonesAdminRouter.delete(
  '/:id',
  validate({ params: zoneIdParamSchema }),
  asyncHandler(controller.deleteZoneHandler),
);
