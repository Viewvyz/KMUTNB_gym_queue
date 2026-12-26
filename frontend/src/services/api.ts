import { io, Socket } from 'socket.io-client';
import { Locale } from '../types';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? 'http://localhost:4000';

export class ApiError extends Error {
  public readonly code: string;
  public readonly messageTh: string;
  public readonly messageEn: string;

  constructor(code: string, messageTh: string, messageEn: string) {
    super(messageEn);
    this.code = code;
    this.messageTh = messageTh;
    this.messageEn = messageEn;
  }

  localized(locale: Locale) {
    return locale === 'th' ? this.messageTh : this.messageEn;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    const err = json?.error;
    throw new ApiError(
      err?.code ?? 'UNKNOWN_ERROR',
      err?.message_th ?? 'เกิดข้อผิดพลาดในการเชื่อมต่อ',
      err?.message_en ?? 'Request failed'
    );
  }
  return json.data as T;
}

export function createRealtimeSocket(): Socket {
  return io(SOCKET_URL || window.location.origin, {
    withCredentials: true,
    transports: ['websocket', 'polling'],
  });
}

