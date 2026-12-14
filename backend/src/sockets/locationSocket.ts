import { Server as SocketIOServer, Socket } from 'socket.io';
import { SOCKET_EVENTS, UserRole } from '@chs/shared';
import { prisma } from '../config/database';
import { logger } from '../config/logger';
import { SocketUser } from './bookingSocket';

export function registerLocationSocketHandlers(io: SocketIOServer, socket: Socket): void {
  const user = socket.data.user as SocketUser | undefined;
  if (!user || user.role !== UserRole.PROVIDER || !user.providerId) {
    return;
  }

  socket.on(
    SOCKET_EVENTS.PROVIDER_LOCATION_UPDATE,
    async (payload: { latitude?: number; longitude?: number; bookingId?: string }) => {
      try {
        if (
          typeof payload?.latitude !== 'number' ||
          typeof payload?.longitude !== 'number' ||
          payload.latitude < -90 ||
          payload.latitude > 90 ||
          payload.longitude < -180 ||
          payload.longitude > 180
        ) {
          return;
        }

        const updated = await prisma.provider.update({
          where: { id: user.providerId },
          data: {
            latitude: payload.latitude,
            longitude: payload.longitude,
            locationUpdatedAt: new Date(),
          },
          select: {
            id: true,
            currentBookingId: true,
            latitude: true,
            longitude: true,
            locationUpdatedAt: true,
          },
        });

        const targetBookingId = payload.bookingId ?? updated.currentBookingId;
        if (targetBookingId) {
          io.to(`booking:${targetBookingId}`).emit(SOCKET_EVENTS.PROVIDER_LOCATION_BROADCAST, {
            bookingId: targetBookingId,
            providerId: updated.id,
            latitude: updated.latitude,
            longitude: updated.longitude,
            updatedAt: updated.locationUpdatedAt?.toISOString(),
          });
        }
      } catch (err) {
        logger.error({ err }, 'Error processing provider location socket update');
      }
    },
  );
}
