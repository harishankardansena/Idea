import { io, Socket } from 'socket.io-client';
import {
  BookingDto,
  ProviderLocationBroadcastPayload,
  SOCKET_EVENTS,
} from '@/types/shared';

export const SOCKET_URL =
  process.env.EXPO_PUBLIC_SOCKET_URL?.replace(/\/$/, '') || 'http://localhost:4000';

let socketInstance: Socket | null = null;
let currentToken: string | null = null;

export function connectSocket(token: string): Socket {
  if (socketInstance && currentToken === token) {
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }

  currentToken = token;
  socketInstance = io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
    timeout: 10000,
  });

  return socketInstance;
}

export function getSocket(): Socket | null {
  return socketInstance;
}

export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
  currentToken = null;
}

export function joinBookingRoom(bookingId: string): void {
  if (!socketInstance || !bookingId) return;
  socketInstance.emit(SOCKET_EVENTS.JOIN_BOOKING, { bookingId });
}

export function leaveBookingRoom(bookingId: string): void {
  if (!socketInstance || !bookingId) return;
  socketInstance.emit(SOCKET_EVENTS.LEAVE_BOOKING, { bookingId });
}

export interface BookingSocketHandlers {
  onBookingUpdated?: (payload: { booking?: BookingDto } & Partial<BookingDto>) => void;
  onBookingAssigned?: (payload: { booking?: BookingDto } & Partial<BookingDto>) => void;
  onProviderLocation?: (payload: ProviderLocationBroadcastPayload) => void;
  onExtraWorkRequested?: (payload: { booking?: BookingDto } & Partial<BookingDto>) => void;
  onExtraWorkResponded?: (payload: { booking?: BookingDto } & Partial<BookingDto>) => void;
  onConnectStateChange?: (connected: boolean) => void;
}

export function subscribeBookingEvents(
  socket: Socket,
  handlers: BookingSocketHandlers
): () => void {
  const handleConnect = () => handlers.onConnectStateChange?.(true);
  const handleDisconnect = () => handlers.onConnectStateChange?.(false);

  if (handlers.onConnectStateChange) {
    handlers.onConnectStateChange(socket.connected);
    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
  }
  if (handlers.onBookingUpdated) {
    socket.on(SOCKET_EVENTS.BOOKING_UPDATED, handlers.onBookingUpdated);
  }
  if (handlers.onBookingAssigned) {
    socket.on(SOCKET_EVENTS.BOOKING_ASSIGNED, handlers.onBookingAssigned);
  }
  if (handlers.onProviderLocation) {
    socket.on(SOCKET_EVENTS.PROVIDER_LOCATION_BROADCAST, handlers.onProviderLocation);
  }
  if (handlers.onExtraWorkRequested) {
    socket.on(SOCKET_EVENTS.EXTRA_WORK_REQUESTED, handlers.onExtraWorkRequested);
  }
  if (handlers.onExtraWorkResponded) {
    socket.on(SOCKET_EVENTS.EXTRA_WORK_RESPONDED, handlers.onExtraWorkResponded);
  }

  return () => {
    socket.off('connect', handleConnect);
    socket.off('disconnect', handleDisconnect);
    if (handlers.onBookingUpdated) {
      socket.off(SOCKET_EVENTS.BOOKING_UPDATED, handlers.onBookingUpdated);
    }
    if (handlers.onBookingAssigned) {
      socket.off(SOCKET_EVENTS.BOOKING_ASSIGNED, handlers.onBookingAssigned);
    }
    if (handlers.onProviderLocation) {
      socket.off(SOCKET_EVENTS.PROVIDER_LOCATION_BROADCAST, handlers.onProviderLocation);
    }
    if (handlers.onExtraWorkRequested) {
      socket.off(SOCKET_EVENTS.EXTRA_WORK_REQUESTED, handlers.onExtraWorkRequested);
    }
    if (handlers.onExtraWorkResponded) {
      socket.off(SOCKET_EVENTS.EXTRA_WORK_RESPONDED, handlers.onExtraWorkResponded);
    }
  };
}
