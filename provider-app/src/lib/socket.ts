import { io, Socket } from 'socket.io-client';
import { API_BASE_URL, getCurrentAccessToken } from './api';
import { BookingDto, BookingOfferDto, SOCKET_EVENTS } from '../types/shared';

function resolveSocketUrl(): string {
  if (process.env.EXPO_PUBLIC_SOCKET_URL) {
    return process.env.EXPO_PUBLIC_SOCKET_URL.replace(/\/+$/, '');
  }
  return API_BASE_URL.replace(/\/api\/v1$/, '');
}

export interface SocketListeners {
  onOfferNew?: (offer: BookingOfferDto) => void;
  onOfferExpired?: (payload: { offerId: string; bookingId?: string }) => void;
  onOfferClaimed?: (payload: { offerId?: string; bookingId: string }) => void;
  onBookingAssigned?: (booking: BookingDto) => void;
  onBookingUpdated?: (booking: BookingDto) => void;
  onExtraWorkResponded?: (payload: {
    bookingId: string;
    approved: boolean;
    booking?: BookingDto;
  }) => void;
}

class ProviderSocketClient {
  private socket: Socket | null = null;
  private currentToken: string | null = null;

  connect(token?: string | null): Socket | null {
    const authToken = token ?? getCurrentAccessToken();
    if (!authToken) return null;

    if (this.socket && this.currentToken === authToken) {
      if (!this.socket.connected) {
        this.socket.connect();
      }
      return this.socket;
    }

    this.disconnect();

    this.currentToken = authToken;
    this.socket = io(resolveSocketUrl(), {
      transports: ['websocket', 'polling'],
      auth: { token: authToken },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 8000,
    });

    return this.socket;
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
      this.currentToken = null;
    }
  }

  subscribe(listeners: SocketListeners): () => void {
    const sock = this.socket ?? this.connect();
    if (!sock) return () => {};

    if (listeners.onOfferNew) {
      sock.on(SOCKET_EVENTS.OFFER_NEW, listeners.onOfferNew);
    }
    if (listeners.onOfferExpired) {
      sock.on(SOCKET_EVENTS.OFFER_EXPIRED, listeners.onOfferExpired);
    }
    if (listeners.onOfferClaimed) {
      sock.on(SOCKET_EVENTS.OFFER_CLAIMED, listeners.onOfferClaimed);
    }
    if (listeners.onBookingAssigned) {
      sock.on(SOCKET_EVENTS.BOOKING_ASSIGNED, listeners.onBookingAssigned);
    }
    if (listeners.onBookingUpdated) {
      sock.on(SOCKET_EVENTS.BOOKING_UPDATED, listeners.onBookingUpdated);
    }
    if (listeners.onExtraWorkResponded) {
      sock.on(SOCKET_EVENTS.EXTRA_WORK_RESPONDED, listeners.onExtraWorkResponded);
    }

    return () => {
      if (listeners.onOfferNew) sock.off(SOCKET_EVENTS.OFFER_NEW, listeners.onOfferNew);
      if (listeners.onOfferExpired) sock.off(SOCKET_EVENTS.OFFER_EXPIRED, listeners.onOfferExpired);
      if (listeners.onOfferClaimed) sock.off(SOCKET_EVENTS.OFFER_CLAIMED, listeners.onOfferClaimed);
      if (listeners.onBookingAssigned) {
        sock.off(SOCKET_EVENTS.BOOKING_ASSIGNED, listeners.onBookingAssigned);
      }
      if (listeners.onBookingUpdated) {
        sock.off(SOCKET_EVENTS.BOOKING_UPDATED, listeners.onBookingUpdated);
      }
      if (listeners.onExtraWorkResponded) {
        sock.off(SOCKET_EVENTS.EXTRA_WORK_RESPONDED, listeners.onExtraWorkResponded);
      }
    };
  }

  joinBooking(bookingId: string): void {
    const sock = this.socket ?? this.connect();
    sock?.emit(SOCKET_EVENTS.JOIN_BOOKING, { bookingId });
  }

  leaveBooking(bookingId: string): void {
    this.socket?.emit(SOCKET_EVENTS.LEAVE_BOOKING, { bookingId });
  }

  emitLocationUpdate(payload: {
    bookingId: string;
    latitude: number;
    longitude: number;
    heading?: number | null;
  }): void {
    const sock = this.socket ?? this.connect();
    sock?.emit(SOCKET_EVENTS.PROVIDER_LOCATION_UPDATE, {
      bookingId: payload.bookingId,
      latitude: payload.latitude,
      longitude: payload.longitude,
      heading: payload.heading ?? undefined,
      timestamp: Date.now(),
    });
  }
}

export const providerSocket = new ProviderSocketClient();
