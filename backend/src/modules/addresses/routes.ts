import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { validate } from '../../middleware/validation';
import { asyncHandler } from '../../utils/asyncHandler';
import * as controller from './controller';
import {
  addressIdParamSchema,
  createAddressBodySchema,
  updateAddressBodySchema,
} from './validator';

export const addressesRouter = Router();

addressesRouter.use(authenticate);

addressesRouter.post(
  '/',
  validate({ body: createAddressBodySchema }),
  asyncHandler(controller.createAddressHandler),
);

addressesRouter.get('/', asyncHandler(controller.listAddressesHandler));

addressesRouter.patch(
  '/:id',
  validate({ params: addressIdParamSchema, body: updateAddressBodySchema }),
  asyncHandler(controller.updateAddressHandler),
);

addressesRouter.delete(
  '/:id',
  validate({ params: addressIdParamSchema }),
  asyncHandler(controller.deleteAddressHandler),
);
