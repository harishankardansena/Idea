import cors from 'cors';
import express, { Request } from 'express';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { PLATFORM_CONSTANTS } from '@chs/shared';
import { env } from './config/env';
import { logger } from './config/logger';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiLimiter } from './middleware/rateLimit';
import { addressesRouter } from './modules/addresses/routes';
import { adminRouter, supportRouter } from './modules/admin/routes';
import { authRouter } from './modules/auth/routes';
import { bookingsRouter } from './modules/bookings/routes';
import {
  categoriesAdminRouter,
  servicesAdminRouter,
  servicesPublicRouter,
} from './modules/categories/routes';
import { offersRouter } from './modules/matching/routes';
import { paymentsRouter } from './modules/payments/routes';
import { providersRouter } from './modules/providers/routes';
import { bookingQuotationsRouter, quotationsRouter } from './modules/quotations/routes';
import { zonesAdminRouter, zonesPublicRouter } from './modules/zones/routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    }),
  );

  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        const expressReq = req as Request;
        if (expressReq.originalUrl?.includes('/payments/webhook')) {
          expressReq.rawBody = buf;
        }
      },
    }),
  );
  app.use(express.urlencoded({ extended: true }));

  app.get('/health', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        status: 'ok',
        environment: env.NODE_ENV,
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      },
    });
  });

  const apiRouter = express.Router();
  apiRouter.use(apiLimiter);

  apiRouter.use('/auth', authRouter);
  apiRouter.use('/zones', zonesPublicRouter);
  apiRouter.use('/services', servicesPublicRouter);
  apiRouter.use('/addresses', addressesRouter);
  apiRouter.use('/providers', providersRouter);
  apiRouter.use('/offers', offersRouter);
  apiRouter.use('/bookings', bookingsRouter);
  apiRouter.use('/bookings', bookingQuotationsRouter);
  apiRouter.use('/quotations', quotationsRouter);
  apiRouter.use('/payments', paymentsRouter);
  apiRouter.use('/support', supportRouter);

  apiRouter.use('/admin/zones', zonesAdminRouter);
  apiRouter.use('/admin/categories', categoriesAdminRouter);
  apiRouter.use('/admin/services', servicesAdminRouter);
  apiRouter.use('/admin', adminRouter);

  app.use(PLATFORM_CONSTANTS.API_PREFIX, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
