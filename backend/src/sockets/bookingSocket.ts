import { Socket } from 'socket.io';
import { SOCKET_EVENTS, UserRole } from '@chs/shared';
import { prisma } from '../config/database';
import { logger } from '../config/logger';

export interface SocketUser {
  id: string;
  role: UserRole;
  providerId?: string;
}

export function registerBookingSocketHandlers(socket: Socket): void {
  const user = socket.data.user as SocketUser | undefined;
  if (!user) {
    return;
  }

  socket.on(SOCKET_EVENTS.JOIN_BOOKING, async (payload: { bookingId?: string } | string) => {
    try {
      const bookingId = typeof payload === 'string' ? payload : payload?.bookingId;
      if (!bookingId) {
        return;
      }

      const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        select: { id: true, customerId: true, providerId: true },
      });

      if (!booking) {
        socket.emit('error', { code: 'BOOKING_NOT_FOUND', message: 'Booking not found' });
        return;
      }

      const isAllowed =
        user.role === UserRole.ADMIN ||
        booking.customerId === user.id ||
        (user.providerId !== undefined && booking.providerId === user.providerId);

      if (!isAllowed) {
        socket.emit('error', { code: 'FORBIDDEN', message: 'Not authorized for booking room' });
        return;
      }

      await socket.join(`booking:${booking.id}`);
    } catch (err) {
      logger.error({ err }, 'Error joining booking socket room');
    }
  });

  socket.on(SOCKET_EVENTS.LEAVE_BOOKING, async (payload: { bookingId?: string } | string) => {
    const bookingId = typeof payload === 'string' ? payload : payload?.bookingId;
    if (bookingId) {
      await socket.leave(`booking:${bookingId}`);
    }
  });
}
