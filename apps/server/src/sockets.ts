import { createHash } from 'crypto';
import { Server } from 'socket.io';
import { env } from './env';
import { prisma } from './db';
import { verifyToken } from './lib/auth';
import { setIO } from './lib/realtime';

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export function initSockets(httpServer: any) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.nodeEnv === 'production' ? env.webOrigin : true,
      credentials: true,
    },
    maxHttpBufferSize: 1e6,
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (token) {
      const payload = verifyToken(String(token));
      if (payload) {
        // Re-check the role against the DB so a demoted admin cannot keep
        // privileged socket access for the lifetime of an old JWT.
        const user = await prisma.user
          .findUnique({
            where: { id: payload.id },
            select: { id: true, name: true, role: true },
          })
          .catch(() => null);
        if (user) socket.data.user = user;
      }
    }
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as { id: string; role: string; name: string } | undefined;
    if (user) {
      socket.join(`user:${user.id}`);
      if (user.role === 'ADMIN' || user.role === 'SECURITY') socket.join('admins');
    }

    socket.emit('time:sync', { serverTime: new Date().toISOString() });

    const timeTimer = setInterval(() => {
      socket.emit('time:sync', { serverTime: new Date().toISOString() });
    }, 30_000);
    timeTimer.unref?.();
    socket.on('disconnect', () => clearInterval(timeTimer));

    socket.on('incident:subscribe', async (payload: any, ack?: Function) => {
      try {
        const publicId = String(payload?.publicId ?? '');
        const token = String(payload?.token ?? '');
        const incident = await prisma.incident.findUnique({
          where: { publicId },
          select: { id: true, accessTokenHash: true },
        });
        if (!incident) {
          ack?.({ ok: false, error: 'Invalid incident token' });
          return;
        }

        const tokenHash = sha256(token);
        let allowed = incident.accessTokenHash === tokenHash;
        if (!allowed) {
          const access = await prisma.incidentAccess.findUnique({
            where: { tokenHash },
            select: { incidentId: true },
          });
          allowed = access?.incidentId === incident.id;
        }
        if (!allowed) {
          ack?.({ ok: false, error: 'Invalid incident token' });
          return;
        }
        socket.join(`incident:${incident.id}`);
        socket.data.incidentId = incident.id;
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, error: 'Subscription failed' });
      }
    });

    socket.on('admin:subscribe', (ack?: Function) => {
      if (user && (user.role === 'ADMIN' || user.role === 'SECURITY')) {
        socket.join('admins');
        ack?.({ ok: true });
      } else {
        ack?.({ ok: false });
      }
    });

    socket.on('volunteer:location', async (payload: any) => {
      if (!user) return;
      const last = Number(socket.data.lastLocationAt ?? 0);
      if (Date.now() - last < 5_000) return;
      socket.data.lastLocationAt = Date.now();
      const lat = Number(payload?.lat);
      const lng = Number(payload?.lng);
      const floor = payload?.floor != null ? Number(payload.floor) : null;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return;

      try {
        await prisma.user.update({
          where: { id: user.id },
          data: {
            lastLat: lat,
            lastLng: lng,
            lastFloor: floor,
            lastLocationAt: new Date(),
          },
        });
        io.to('admins').emit('admin:presence', {
          userId: user.id,
          name: user.name,
          isAvailable: true,
          lat,
          lng,
          floor: floor ?? 0,
          at: new Date().toISOString(),
        });
      } catch {
        // Ignore malformed/throttled updates.
      }
    });
  });

  setIO(io);
  return io;
}
