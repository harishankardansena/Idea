import { Server as SocketIOServer } from 'socket.io';

let ioInstance: SocketIOServer | null = null;

export function setSocketServer(io: SocketIOServer): void {
  ioInstance = io;
}

export function getSocketServer(): SocketIOServer | null {
  return ioInstance;
}

export function emitToRoom(room: string, event: string, payload: unknown): void {
  if (!ioInstance) {
    return;
  }
  ioInstance.to(room).emit(event, payload);
}
