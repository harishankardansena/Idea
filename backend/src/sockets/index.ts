import { Server as HttpServer } from 'node:http';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import { UserRole, UserStatus } from '@chs/shared';
import { prisma } from '../config/database';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { AccessTokenPayload } from '../middleware/auth';
import { setSocketServer } from '../utils/socketEmitter';
import { registerBookingSocketHandlers } from './bookingSocket';
import { registerLocationSocketHandlers } from './locationSocket';

export function initSockets(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN === '*' ? '*' : env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const tokenFromAuth = socket.handshake.auth?.token as string | undefined;
      const authHeader = socket.handshake.headers.authorization;
      const rawToken =
        tokenFromAuth ??
        (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined);

      if (!rawToken) {
        next(new Error('Unauthorized: missing token'));
        return;
      }

      const payload = jwt.verify(rawToken, env.JWT_SECRET) as AccessTokenPayload;
      if (payload.type !== 'access' || !payload.sub) {
        next(new Error('Unauthorized: invalid token'));
        return;
      }

      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          role: true,
          status: true,
          providerProfile: { select: { id: true } },
        },
      });

      if (!user || user.status !== UserStatus.ACTIVE) {
        next(new Error('Unauthorized: inactive account'));
        return;
      }

      socket.data.user = {
        id: user.id,
        role: user.role as UserRole,
        providerId: user.providerProfile?.id,
      };

      next();
    } catch {
      next(new Error('Unauthorized: token verification failed'));
    }
  });

  io.on('connection', async (socket) => {
    const user = socket.data.user as { id: string; role: UserRole; providerId?: string };
    await socket.join(`user:${user.id}`);
    if (user.providerId) {
      await socket.join(`provider:${user.providerId}`);
    }

    registerBookingSocketHandlers(socket);
    registerLocationSocketHandlers(io, socket);

    socket.on('disconnect', () => {
      logger.debug({ userId: user.id, socketId: socket.id }, 'Socket disconnected');
    });
  });

  setSocketServer(io);
  return io;
}
