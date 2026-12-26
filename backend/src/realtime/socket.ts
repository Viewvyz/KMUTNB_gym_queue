import { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { env } from '../config/env';

let ioInstance: Server | null = null;

function parseCookieHeader(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  const parts = header.split(';');
  for (const part of parts) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

export function initSocket(httpServer: HttpServer): Server {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.FRONTEND_URL,
      credentials: true,
    },
  });

  ioInstance.on('connection', (socket) => {
    // Allow everyone to receive public queue & equipment updates
    socket.join('public');

    // Authenticate personal room if token provided via cookie or handshake auth
    const authToken =
      (socket.handshake.auth?.token as string | undefined) ??
      parseCookieHeader(socket.handshake.headers.cookie, 'gymqueue_token');

    if (authToken) {
      try {
        const payload = jwt.verify(authToken, env.JWT_SECRET) as { sub: string };
        if (payload?.sub) {
          socket.join(`user:${payload.sub}`);
        }
      } catch {
        // Invalid token stays in public room only
      }
    }

    socket.on('join:user', (userId: string) => {
      // Only trusted when re-authenticating isn't bypassed; clients should reconnect with cookie/auth
      void userId;
    });
  });

  return ioInstance;
}

export function emitQueueUpdated(payload: unknown) {
  ioInstance?.to('public').emit('queue:updated', payload);
}

export function emitEquipmentUpdated(payload: unknown) {
  ioInstance?.to('public').emit('equipment:updated', payload);
}

export function emitClockUpdated(payload: unknown) {
  ioInstance?.to('public').emit('clock:updated', payload);
}

export function emitBookingUpdated(userId: string, payload: unknown) {
  ioInstance?.to(`user:${userId}`).emit('booking:updated', payload);
}

export function emitSlotOffered(userId: string, payload: unknown) {
  ioInstance?.to(`user:${userId}`).emit('slot:offered', payload);
}

export function emitNotificationNew(userId: string, payload: unknown) {
  ioInstance?.to(`user:${userId}`).emit('notification:new', payload);
}

