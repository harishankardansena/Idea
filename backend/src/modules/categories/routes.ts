import { Router } from 'express';
import { UserRole } from '@chs/shared';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/roles';
import { validate } from '../../middleware/validation';
import { asyncHandler } from '../../utils/asyncHandler';
import * as controller from './controller';
import {
  createCategoryBodySchema,
  createServiceBodySchema,
  idParamSchema,
  servicesQuerySchema,
  updateCategoryBodySchema,
  updateServiceBodySchema,
} from './validator';

export const servicesPublicRouter = Router();
servicesPublicRouter.get('/categories', asyncHandler(controller.listActiveCategoriesHandler));
servicesPublicRouter.get(
  '/',
  validate({ query: servicesQuerySchema }),
  asyncHandler(controller.listActiveServicesHandler),
);

export const categoriesAdminRouter = Router();
categoriesAdminRouter.use(authenticate, requireRole(UserRole.ADMIN));
categoriesAdminRouter.get('/', asyncHandler(controller.listAllCategoriesHandler));
categoriesAdminRouter.post(
  '/',
  validate({ body: createCategoryBodySchema }),
  asyncHandler(controller.createCategoryHandler),
);
categoriesAdminRouter.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateCategoryBodySchema }),
  asyncHandler(controller.updateCategoryHandler),
);
categoriesAdminRouter.delete(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(controller.deleteCategoryHandler),
);

export const servicesAdminRouter = Router();
servicesAdminRouter.use(authenticate, requireRole(UserRole.ADMIN));
servicesAdminRouter.get(
  '/',
  validate({ query: servicesQuerySchema }),
  asyncHandler(controller.listAllServicesHandler),
);
servicesAdminRouter.post(
  '/',
  validate({ body: createServiceBodySchema }),
  asyncHandler(controller.createServiceHandler),
);
servicesAdminRouter.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateServiceBodySchema }),
  asyncHandler(controller.updateServiceHandler),
);
servicesAdminRouter.delete(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(controller.deleteServiceHandler),
);
