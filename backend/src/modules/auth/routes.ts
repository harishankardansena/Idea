import { Router } from 'express';
import { authenticate, optionalAuth } from '../../middleware/auth';
import { authLimiter, otpLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validation';
import { asyncHandler } from '../../utils/asyncHandler';
import * as controller from './controller';
import {
  logoutBodySchema,
  refreshTokenBodySchema,
  sendOtpBodySchema,
  verifyOtpBodySchema,
} from './validator';

export const authRouter = Router();

authRouter.post(
  '/send-otp',
  otpLimiter,
  validate({ body: sendOtpBodySchema }),
  asyncHandler(controller.sendOtpHandler),
);

authRouter.post(
  '/verify-otp',
  authLimiter,
  validate({ body: verifyOtpBodySchema }),
  asyncHandler(controller.verifyOtpHandler),
);

authRouter.post(
  '/refresh',
  authLimiter,
  validate({ body: refreshTokenBodySchema }),
  asyncHandler(controller.refreshHandler),
);

authRouter.post(
  '/logout',
  optionalAuth,
  validate({ body: logoutBodySchema }),
  asyncHandler(controller.logoutHandler),
);

authRouter.get('/me', authenticate, asyncHandler(controller.meHandler));
