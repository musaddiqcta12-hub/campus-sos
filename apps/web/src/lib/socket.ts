import { io, Socket } from 'socket.io-client';

export function connectSocket(token?: string): Socket {
  const base = (import.meta.env.VITE_API_URL as string | undefined) || undefined;
  return io(base, {
    auth: token ? { token } : {},
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 800,
    reconnectionAttempts: 20,
  });
}

export function subscribeToIncident(
  socket: Socket,
  publicId: string,
  token: string,
  onUpdate: (incident: any) => void
) {
  socket.emit('incident:subscribe', { publicId, token }, (result: any) => {
    if (!result?.ok) console.warn('incident subscribe failed', result?.error);
  });
  socket.on('incident:update', (payload: any) => {
    if (payload?.incident?.publicId === publicId) onUpdate(payload.incident);
  });
}
