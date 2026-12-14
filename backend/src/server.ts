import http from 'node:http';
import { createApp } from './app';
import { disconnectDatabase } from './config/database';
import { env } from './config/env';
import { logger } from './config/logger';
import { disconnectRedis } from './config/redis';
import { initMatchingQueue, shutdownMatchingQueue } from './modules/matching/service';
import { initSockets } from './sockets';

const app = createApp();
const httpServer = http.createServer(app);

initSockets(httpServer);
initMatchingQueue();

httpServer.listen(env.PORT, () => {
  logger.info(
    {
      port: env.PORT,
      env: env.NODE_ENV,
      otpMode: env.OTP_MODE,
    },
    'CHS Backend server started',
  );
});

let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  logger.info({ signal }, 'Shutting down server gracefully...');

  httpServer.close(async () => {
    try {
      await shutdownMatchingQueue();
      await disconnectRedis();
      await disconnectDatabase();
      logger.info('Shutdown complete');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'Error during shutdown');
      process.exit(1);
    }
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
