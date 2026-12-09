import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { env } from './env';
import { prisma } from './db';
import { adminRequired, authRequired, comparePassword, signToken } from './lib/auth';
import { ApiError, asyncHandler } from './lib/http';
import { haversineMeters } from './lib/geo';
import { hashIp, rateLimit } from './lib/rateLimit';
import { getVapidPublicKey, sendPushToUser } from './lib/push';
import { getAnalytics } from './lib/analytics';
import { buildPosterPdf, zonePublicUrl } from './lib/qr';
import { adminIncident, publicIncident } from './lib/serializers';
import { emitToAdmins } from './lib/realtime';
import {
  acceptAssignment,
  activeAssignmentsForVolunteer,
  autoAcceptAssignment,
  cancelIncident,
  createIncident,
  declineAssignment,
  dispatchWave,
  forceEscalateToSecurity,
  getAssignmentDetail,
  getIncidentByPublicId,
  getIncidentFull,
  getRouteForAssignment,
  moveVolunteers,
  resetDemo,
  resolveIncident,
  verifyIncidentToken,
} from './services/incidents';

export const api = Router();

// A valid bcrypt hash used to equalise timing when the email does not exist.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('campus-sos-dummy-password', 10);

function publicBaseUrl(req: any): string {
  const configured = env.publicWebUrl.replace(/\/$/, '');
  const candidate = typeof req.query.baseUrl === 'string' ? req.query.baseUrl.trim() : '';
  let origin = '';

  if (candidate) {
    try {
      const url = new URL(candidate);
      if (url.protocol === 'http:' || url.protocol === 'https:') origin = url.origin;
    } catch {
      // fall through to configured value
    }
  }

  const isLocal = (value: string) => /localhost|127\.0\.0\.1/.test(value);
  if (origin && !isLocal(origin)) return origin;
  if (configured && !isLocal(configured)) return configured;
  return origin || configured;
}

const safeUser = (u: any) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  languages: u.languages,
  training: u.training,
  isAvailable: u.isAvailable,
  lastLat: u.lastLat,
  lastLng: u.lastLng,
  lastFloor: u.lastFloor,
  lastZoneId: u.lastZoneId,
  lastLocationAt: u.lastLocationAt,
});

api.get(
  '/health',
  asyncHandler(async (_req, res) => {
    let db = 'ok';
    try {
      await prisma.$queryRawUnsafe('SELECT 1');
    } catch {
      db = 'down';
    }
    res.json({ ok: db === 'ok', db, uptimeSeconds: Math.round(process.uptime()) });
  })
);

// ---------- Public zones ----------
api.get(
  '/zones',
  asyncHandler(async (_req, res) => {
    const zones = await prisma.zone.findMany({
      include: { building: true },
      orderBy: { code: 'asc' },
    });
    res.json(
      zones.map((z) => ({
        id: z.id,
        code: z.code,
        name: z.name,
        floor: z.floor,
        lat: z.lat,
        lng: z.lng,
        mapX: z.mapX,
        mapY: z.mapY,
        building: {
          id: z.building.id,
          code: z.building.code,
          name: z.building.name,
          floors: z.building.floors,
        },
      }))
    );
  })
);

api.get(
  '/zones/:code',
  asyncHandler(async (req, res) => {
    const zone = await prisma.zone.findUnique({
      where: { code: req.params.code },
      include: {
        building: true,
        kits: { where: { status: { not: 'MISSING' } } },
      },
    });
    if (!zone) throw new ApiError(404, 'ZONE_NOT_FOUND', 'Unknown QR zone.');

    const kits = zone.kits
      .map((kit) => ({
        ...kit,
        distanceMeters: Math.round(haversineMeters(zone, kit)),
        contents: safeJsonArray(kit.contents),
      }))
      .sort((a, b) => a.distanceMeters - b.distanceMeters);

    res.json({
      id: zone.id,
      code: zone.code,
      name: zone.name,
      floor: zone.floor,
      lat: zone.lat,
      lng: zone.lng,
      mapX: zone.mapX,
      mapY: zone.mapY,
      building: {
        id: zone.building.id,
        code: zone.building.code,
        name: zone.building.name,
        floors: zone.building.floors,
      },
      nearestKit: kits[0] ?? null,
    });
  })
);

// ---------- Auth ----------
api.post(
  '/auth/login',
  asyncHandler(async (req, res) => {
    const body = z
      .object({ email: z.string().email(), password: z.string().min(1) })
      .parse(req.body);

    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const email = body.email.toLowerCase();
    const ipLimit = rateLimit(`login:ip:${ip}`, 50, 15 * 60 * 1000);
    const emailLimit = rateLimit(`login:email:${email}`, 5, 15 * 60 * 1000);
    if (!ipLimit.allowed || !emailLimit.allowed) {
      throw new ApiError(429, 'RATE_LIMITED', 'Too many sign-in attempts. Try again in a few minutes.', {
        retryAfterSeconds: Math.max(ipLimit.retryAfterSeconds, emailLimit.retryAfterSeconds),
      });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    const valid = await comparePassword(
      body.password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH
    );
    if (!user || !valid) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }

    res.json({ token: signToken(user), user: safeUser(user) });
  })
);

api.get(
  '/auth/me',
  authRequired,
  asyncHandler(async (req: any, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'Account not found.');
    res.json({ user: safeUser(user) });
  })
);

// ---------- Incident / reporter ----------
api.post(
  '/incidents',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        zoneCode: z.string().min(3),
        type: z.enum(['MEDICAL', 'FIRE', 'ACCIDENT', 'HARASSMENT']),
        note: z.string().max(280).optional(),
        lang: z.string().max(5).optional(),
        clientId: z.string().max(80).optional(),
      })
      .parse(req.body);

    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const result = await createIncident({
      ...body,
      ipHash: hashIp(ip),
    });

    res.status(result.deduped ? 200 : 201).json({
      publicId: result.incident.publicId,
      accessToken: result.accessToken,
      deduped: result.deduped,
      incident: result.incident,
    });
  })
);

api.get(
  '/incidents/:publicId',
  asyncHandler(async (req: any, res) => {
    const incident = await getIncidentByPublicId(req.params.publicId);
    if (!incident) throw new ApiError(404, 'INCIDENT_NOT_FOUND', 'Incident not found.');

    const token = req.headers['x-incident-token'];
    const isAdmin = req.user && (req.user.role === 'ADMIN' || req.user.role === 'SECURITY');
    if (!isAdmin && !(await verifyIncidentToken(incident, token ? String(token) : undefined))) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Invalid incident token.');
    }

    res.json(publicIncident(incident));
  })
);

api.post(
  '/incidents/:publicId/cancel',
  asyncHandler(async (req, res) => {
    const token = req.headers['x-incident-token'];
    if (!token) throw new ApiError(401, 'UNAUTHORIZED', 'Incident token required.');
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const incident = await cancelIncident(req.params.publicId, String(token), hashIp(ip));
    res.json({ ok: true, incident });
  })
);

// ---------- Volunteer ----------
api.get(
  '/volunteer/me',
  authRequired,
  asyncHandler(async (req: any, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found.');
    res.json({ user: safeUser(user), assignments: await activeAssignmentsForVolunteer(user.id) });
  })
);

api.patch(
  '/volunteer/status',
  authRequired,
  asyncHandler(async (req: any, res) => {
    const body = z
      .object({
        isAvailable: z.boolean().optional(),
        lat: z.number().optional(),
        lng: z.number().optional(),
        floor: z.number().int().optional(),
        zoneCode: z.string().optional(),
      })
      .parse(req.body);

    let lat = body.lat;
    let lng = body.lng;
    let floor = body.floor;
    let lastZoneId: string | undefined;

    if (body.zoneCode) {
      const zone = await prisma.zone.findUnique({ where: { code: body.zoneCode } });
      if (!zone) throw new ApiError(404, 'ZONE_NOT_FOUND', 'Unknown zone.');
      lat = zone.lat;
      lng = zone.lng;
      floor = zone.floor;
      lastZoneId = zone.id;
    }

    const data: any = {};
    if (body.isAvailable !== undefined) data.isAvailable = body.isAvailable;

    if (body.isAvailable === false) {
      const active = await prisma.incidentAssignment.count({
        where: {
          volunteerId: req.user.id,
          status: { in: ['ALERTED', 'ACCEPTED'] },
          incident: { status: { in: ['ALERTING', 'ACCEPTED', 'ESCALATED'] } },
        },
      });
      if (active > 0) {
        throw new ApiError(
          409,
          'ACTIVE_ASSIGNMENT',
          'Finish your active alert before going off duty.'
        );
      }

      // Privacy: erase the last known point as soon as the volunteer goes off duty.
      data.lastLat = null;
      data.lastLng = null;
      data.lastFloor = null;
      data.lastZoneId = null;
      data.lastLocationAt = null;
    } else {
      if (lat !== undefined) data.lastLat = lat;
      if (lng !== undefined) data.lastLng = lng;
      if (floor !== undefined) data.lastFloor = floor;
      if (lastZoneId !== undefined) data.lastZoneId = lastZoneId;
      if (lat !== undefined || lng !== undefined) data.lastLocationAt = new Date();
    }

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data,
    });

    emitToAdmins('admin:presence', {
      userId: user.id,
      name: user.name,
      isAvailable: user.isAvailable,
      lat: user.lastLat ?? 0,
      lng: user.lastLng ?? 0,
      floor: user.lastFloor ?? 0,
      at: new Date().toISOString(),
    });

    res.json({ user: safeUser(user) });
  })
);

api.post(
  '/volunteer/location',
  authRequired,
  asyncHandler(async (req: any, res) => {
    const body = z
      .object({
        lat: z.number(),
        lng: z.number(),
        floor: z.number().int().optional(),
        zoneCode: z.string().optional(),
      })
      .parse(req.body);

    let { lat, lng, floor } = body;
    let lastZoneId: string | undefined;
    if (body.zoneCode) {
      const zone = await prisma.zone.findUnique({ where: { code: body.zoneCode } });
      if (zone) {
        lat = zone.lat;
        lng = zone.lng;
        floor = zone.floor;
        lastZoneId = zone.id;
      }
    }

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        lastLat: lat,
        lastLng: lng,
        lastFloor: floor,
        lastZoneId,
        lastLocationAt: new Date(),
      },
    });

    emitToAdmins('admin:presence', {
      userId: user.id,
      name: user.name,
      isAvailable: user.isAvailable,
      lat,
      lng,
      floor: floor ?? 0,
      at: new Date().toISOString(),
    });

    res.json({ ok: true });
  })
);

api.get(
  '/volunteer/assignments',
  authRequired,
  asyncHandler(async (req: any, res) => {
    res.json(await activeAssignmentsForVolunteer(req.user.id));
  })
);

api.get(
  '/volunteer/history',
  authRequired,
  asyncHandler(async (req: any, res) => {
    const rows = await prisma.incidentAssignment.findMany({
      where: {
        volunteerId: req.user.id,
        status: { in: ['ACCEPTED', 'DECLINED', 'TIMEOUT', 'CANCELLED'] },
      },
      include: {
        incident: {
          include: { zone: { include: { building: true } }, building: true },
        },
      },
      orderBy: { alertedAt: 'desc' },
      take: 25,
    });

    const accepted = rows.filter((row) => row.status === 'ACCEPTED');
    const resolved = accepted.filter((row) => row.incident.status === 'RESOLVED');
    const responseValues = accepted
      .map((row) => row.incident.responseSeconds)
      .filter((value): value is number => typeof value === 'number');
    const avgResponseSeconds = responseValues.length
      ? Math.round(responseValues.reduce((sum, value) => sum + value, 0) / responseValues.length)
      : 0;

    res.json({
      stats: {
        totalAssignments: rows.length,
        accepted: accepted.length,
        resolved: resolved.length,
        avgResponseSeconds,
      },
      items: rows.map((row) => ({
        assignmentId: row.id,
        status: row.status,
        wave: row.wave,
        distanceMeters: row.distanceMeters,
        etaSeconds: row.etaSeconds,
        alertedAt: row.alertedAt,
        respondedAt: row.respondedAt,
        incident: {
          publicId: row.incident.publicId,
          type: row.incident.type,
          status: row.incident.status,
          createdAt: row.incident.createdAt,
          acceptedAt: row.incident.acceptedAt,
          resolvedAt: row.incident.resolvedAt,
          responseSeconds: row.incident.responseSeconds,
          zone: {
            code: row.incident.zone.code,
            name: row.incident.zone.name,
            building: row.incident.zone.building.name,
            floor: row.incident.floor,
          },
        },
      })),
    });
  })
);

api.get(
  '/assignments/:id',
  authRequired,
  asyncHandler(async (req: any, res) => {
    res.json(await getAssignmentDetail(req.params.id, req.user.id));
  })
);

api.post(
  '/assignments/:id/accept',
  authRequired,
  asyncHandler(async (req: any, res) => {
    res.json(await acceptAssignment(req.params.id, req.user.id));
  })
);

api.post(
  '/assignments/:id/decline',
  authRequired,
  asyncHandler(async (req: any, res) => {
    res.json(await declineAssignment(req.params.id, req.user.id));
  })
);

api.get(
  '/assignments/:id/route',
  authRequired,
  asyncHandler(async (req: any, res) => {
    res.json(await getRouteForAssignment(req.params.id, req.user.id));
  })
);

api.post(
  '/assignments/:id/resolve',
  authRequired,
  asyncHandler(async (req: any, res) => {
    const assignment = await prisma.incidentAssignment.findUnique({
      where: { id: req.params.id },
      include: { incident: true },
    });
    if (!assignment) throw new ApiError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment not found.');
    if (assignment.volunteerId !== req.user.id) {
      throw new ApiError(403, 'FORBIDDEN', 'Not your assignment.');
    }
    if (assignment.status !== 'ACCEPTED') {
      throw new ApiError(409, 'CONFLICT', 'Accept the alert before resolving it.');
    }
    const incident = await resolveIncident(assignment.incidentId, 'RESOLVED', req.user);
    res.json({ ok: true, incident });
  })
);

// ---------- Admin ----------
api.get(
  '/admin/overview',
  adminRequired,
  asyncHandler(async (_req, res) => {
    const [active, volunteerTotal, volunteerAvailable, kitTotal, kitOk, kitLow, kitMissing, analytics] =
      await Promise.all([
        prisma.incident.findMany({
          where: { status: { in: ['ALERTING', 'ACCEPTED', 'ESCALATED'] } },
          include: {
            zone: { include: { building: true } },
            building: true,
            assignedKit: true,
            acceptedBy: true,
            assignments: { include: { volunteer: true }, orderBy: { alertedAt: 'asc' } },
            auditLogs: { orderBy: { createdAt: 'asc' } },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
        prisma.user.count({ where: { role: 'VOLUNTEER' } }),
        prisma.user.count({ where: { role: 'VOLUNTEER', isAvailable: true } }),
        prisma.kit.count(),
        prisma.kit.count({ where: { status: 'OK' } }),
        prisma.kit.count({ where: { status: 'LOW' } }),
        prisma.kit.count({ where: { status: 'MISSING' } }),
        getAnalytics(7),
      ]);

    res.json({
      activeIncidents: active.map(adminIncident),
      volunteers: { total: volunteerTotal, available: volunteerAvailable },
      kits: { total: kitTotal, ok: kitOk, low: kitLow, missing: kitMissing },
      analytics,
      serverTime: new Date().toISOString(),
    });
  })
);

api.get(
  '/admin/incidents',
  adminRequired,
  asyncHandler(async (req, res) => {
    const status = String(req.query.status ?? 'active');
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50)));
    const incidents = await prisma.incident.findMany({
      where:
        status === 'all'
          ? {}
          : { status: { in: ['ALERTING', 'ACCEPTED', 'ESCALATED'] } },
      include: {
        zone: { include: { building: true } },
        building: true,
        assignedKit: true,
        acceptedBy: true,
        assignments: { include: { volunteer: true }, orderBy: { alertedAt: 'asc' } },
        auditLogs: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    res.json(incidents.map(adminIncident));
  })
);

api.get(
  '/admin/incidents/:id',
  adminRequired,
  asyncHandler(async (req, res) => {
    const incident = await getIncidentFull(req.params.id);
    if (!incident) throw new ApiError(404, 'INCIDENT_NOT_FOUND', 'Incident not found.');
    res.json(adminIncident(incident));
  })
);

api.post(
  '/admin/incidents/:id/escalate',
  adminRequired,
  asyncHandler(async (req, res) => {
    const incident = await getIncidentFull(req.params.id);
    if (!incident) throw new ApiError(404, 'INCIDENT_NOT_FOUND', 'Incident not found.');
    if (incident.status === 'ESCALATED') return res.json({ ok: true, alreadyEscalated: true });
    if (incident.status !== 'ALERTING') {
      throw new ApiError(409, 'CONFLICT', 'Only an active alert can be escalated.');
    }
    await forceEscalateToSecurity(incident.id);
    const updated = await getIncidentFull(incident.id);
    res.json({ ok: true, incident: adminIncident(updated) });
  })
);

api.post(
  '/admin/incidents/:id/resolve',
  adminRequired,
  asyncHandler(async (req: any, res) => {
    const body = z
      .object({
        outcome: z.enum(['RESOLVED', 'FALSE_ALARM']).default('RESOLVED'),
        note: z.string().max(280).optional(),
      })
      .parse(req.body ?? {});
    const incident = await resolveIncident(req.params.id, body.outcome, req.user);
    res.json({ ok: true, incident });
  })
);

api.get(
  '/admin/volunteers',
  adminRequired,
  asyncHandler(async (_req, res) => {
    const volunteers = await prisma.user.findMany({
      where: { role: { in: ['VOLUNTEER', 'SECURITY'] } },
      include: {
        assignments: {
          where: { status: { in: ['ALERTED', 'ACCEPTED'] } },
          include: { incident: { select: { publicId: true, status: true } } },
        },
      },
      orderBy: { name: 'asc' },
    });
    res.json(
      volunteers.map((v) => ({
        ...safeUser(v),
        activeAssignments: v.assignments.length,
      }))
    );
  })
);

api.patch(
  '/admin/volunteers/:id',
  adminRequired,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        training: z.enum(['BASIC', 'FIRST_AID', 'CPR']).optional(),
        isAvailable: z.boolean().optional(),
        languages: z.string().max(30).optional(),
      })
      .parse(req.body);
    const user = await prisma.user.update({ where: { id: req.params.id }, data: body });
    res.json(safeUser(user));
  })
);

api.get(
  '/admin/kits',
  adminRequired,
  asyncHandler(async (_req, res) => {
    const kits = await prisma.kit.findMany({
      include: { building: true, zone: true },
      orderBy: { code: 'asc' },
    });
    res.json(
      kits.map((k) => ({
        id: k.id,
        code: k.code,
        label: k.label,
        floor: k.floor,
        lat: k.lat,
        lng: k.lng,
        mapX: k.mapX,
        mapY: k.mapY,
        status: k.status,
        contents: safeJsonArray(k.contents),
        lastCheckedAt: k.lastCheckedAt,
        building: { id: k.building.id, code: k.building.code, name: k.building.name },
        zone: k.zone ? { code: k.zone.code, name: k.zone.name, floor: k.zone.floor } : null,
      }))
    );
  })
);

api.patch(
  '/admin/kits/:id',
  adminRequired,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        status: z.enum(['OK', 'LOW', 'MISSING']).optional(),
        contents: z.array(z.string()).optional(),
        lastCheckedAt: z.string().optional(),
      })
      .parse(req.body);
    const kit = await prisma.kit.update({
      where: { id: req.params.id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.contents ? { contents: JSON.stringify(body.contents) } : {}),
        ...(body.lastCheckedAt ? { lastCheckedAt: new Date(body.lastCheckedAt) } : {}),
      },
    });
    emitToAdmins('kit:update', { kit: { id: kit.id, status: kit.status } });
    res.json({ ...kit, contents: safeJsonArray(kit.contents) });
  })
);

api.get(
  '/admin/analytics',
  adminRequired,
  asyncHandler(async (req, res) => {
    res.json(await getAnalytics(Number(req.query.days ?? 7)));
  })
);

api.get(
  '/admin/qr',
  adminRequired,
  asyncHandler(async (req, res) => {
    const buildingId = String(req.query.buildingId ?? '');
    const floor = Number(req.query.floor ?? 1);
    const building = await prisma.building.findUnique({ where: { id: buildingId } });
    if (!building) throw new ApiError(404, 'BUILDING_NOT_FOUND', 'Building not found.');
    const zones = await prisma.zone.findMany({
      where: { buildingId, floor },
      orderBy: { code: 'asc' },
    });
    const baseUrl = publicBaseUrl(req);
    res.json({
      building: { id: building.id, name: building.name, code: building.code, floors: building.floors },
      floor,
      baseUrl,
      zones: zones.map((z) => ({
        id: z.id,
        code: z.code,
        name: z.name,
        floor: z.floor,
        mapX: z.mapX,
        mapY: z.mapY,
        url: zonePublicUrl(z.code, baseUrl),
      })),
    });
  })
);

api.get(
  '/admin/qr.pdf',
  adminRequired,
  asyncHandler(async (req, res) => {
    const buildingId = String(req.query.buildingId ?? '');
    const floor = Number(req.query.floor ?? 1);
    const building = await prisma.building.findUnique({ where: { id: buildingId } });
    if (!building) throw new ApiError(404, 'BUILDING_NOT_FOUND', 'Building not found.');
    const zones = await prisma.zone.findMany({
      where: { buildingId, floor },
      orderBy: { code: 'asc' },
    });
    const pdf = await buildPosterPdf(building.name, floor, zones, publicBaseUrl(req));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="campus-sos-${building.code}-floor-${floor}.pdf"`
    );
    res.send(pdf);
  })
);

api.get(
  '/admin/abuse',
  adminRequired,
  asyncHandler(async (_req, res) => {
    const rows = await prisma.reporterStat.findMany({
      orderBy: { incidents: 'desc' },
      take: 50,
    });
    res.json(rows);
  })
);

api.post(
  '/admin/abuse/:ipHash/unblock',
  adminRequired,
  asyncHandler(async (req, res) => {
    await prisma.reporterStat.update({
      where: { ipHash: req.params.ipHash },
      data: { blockedUntil: null, falseAlarms: 0 },
    });
    res.json({ ok: true });
  })
);

api.get(
  '/admin/sms',
  adminRequired,
  asyncHandler(async (_req, res) => {
    const rows = await prisma.smsOutbox.findMany({
      orderBy: { createdAt: 'desc' },
      take: 25,
      include: {
        incident: { select: { publicId: true, type: true, status: true } },
      },
    });
    res.json(
      rows.map((row) => ({
        id: row.id,
        toPhone: row.toPhone,
        body: row.body,
        provider: row.provider,
        status: row.status,
        createdAt: row.createdAt,
        sentAt: row.sentAt,
        incident: row.incident,
      }))
    );
  })
);

// ---------- Push ----------
api.get(
  '/push/public-key',
  asyncHandler(async (_req, res) => {
    res.json({ publicKey: getVapidPublicKey() });
  })
);

api.post(
  '/push/subscribe',
  authRequired,
  asyncHandler(async (req: any, res) => {
    const body = z
      .object({
        endpoint: z.string().url(),
        keys: z.object({ p256dh: z.string(), auth: z.string() }),
      })
      .parse(req.body);

    await prisma.pushSubscription.upsert({
      where: { endpoint: body.endpoint },
      create: {
        userId: req.user.id,
        endpoint: body.endpoint,
        p256dh: body.keys.p256dh,
        auth: body.keys.auth,
      },
      update: { userId: req.user.id, p256dh: body.keys.p256dh, auth: body.keys.auth },
    });

    res.json({ ok: true });
  })
);

api.delete(
  '/push/subscribe',
  authRequired,
  asyncHandler(async (req: any, res) => {
    const body = z.object({ endpoint: z.string() }).parse(req.body);
    await prisma.pushSubscription.deleteMany({
      where: { endpoint: body.endpoint, userId: req.user.id },
    });
    res.json({ ok: true });
  })
);

// ---------- Demo simulator ----------
function demoEnabled() {
  if (!env.demoMode) throw new ApiError(404, 'DEMO_DISABLED', 'Demo mode is disabled.');
}

api.get(
  '/demo/state',
  adminRequired,
  asyncHandler(async (_req, res) => {
    demoEnabled();
    const [incidents, volunteers] = await Promise.all([
      prisma.incident.findMany({
        include: {
          zone: { include: { building: true } },
          building: true,
          assignedKit: true,
          acceptedBy: true,
          assignments: { include: { volunteer: true }, orderBy: { alertedAt: 'asc' } },
          auditLogs: { orderBy: { createdAt: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      prisma.user.findMany({
        where: { role: { in: ['VOLUNTEER', 'SECURITY'] } },
        orderBy: { name: 'asc' },
      }),
    ]);
    res.json({
      incidents: incidents.map(adminIncident),
      volunteers: volunteers.map((v) => ({
        id: v.id,
        name: v.name,
        email: v.email,
        role: v.role,
        training: v.training,
        isAvailable: v.isAvailable,
        lat: v.lastLat,
        lng: v.lastLng,
        floor: v.lastFloor,
        lastLocationAt: v.lastLocationAt,
      })),
    });
  })
);

api.post(
  '/demo/move',
  adminRequired,
  asyncHandler(async (_req, res) => {
    demoEnabled();
    const moved = await moveVolunteers();
    res.json({ ok: true, moved });
  })
);

api.post(
  '/demo/incident',
  adminRequired,
  asyncHandler(async (req, res) => {
    demoEnabled();
    const body = z
      .object({
        zoneCode: z.string().optional(),
        type: z.enum(['MEDICAL', 'FIRE', 'ACCIDENT', 'HARASSMENT']).optional(),
        note: z.string().max(280).optional(),
        autoAcceptAfterMs: z.number().int().min(0).max(30_000).optional(),
      })
      .parse(req.body ?? {});

    let zoneCode = body.zoneCode;
    if (!zoneCode) {
      const zones = await prisma.zone.findMany();
      zoneCode = zones[Math.floor(Math.random() * zones.length)].code;
    }

    const result = await createIncident({
      zoneCode,
      type: body.type ?? 'MEDICAL',
      note: body.note ?? 'Demo emergency — volunteer response drill',
      lang: 'en',
      clientId: `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      ipHash: 'demo-simulator',
    });

    const created = await prisma.incident.findUnique({
      where: { publicId: result.incident.publicId },
      select: { id: true },
    });

    const delay = body.autoAcceptAfterMs ?? 3500;
    if (body.autoAcceptAfterMs !== undefined && created) {
      setTimeout(() => {
        autoAcceptAssignment(created.id).catch((err) =>
          console.error('[demo] auto-accept failed', err)
        );
      }, delay);
    }

    res.status(201).json(result.incident);
  })
);

api.post(
  '/demo/accept',
  adminRequired,
  asyncHandler(async (req, res) => {
    demoEnabled();
    const body = z.object({ assignmentId: z.string().optional() }).parse(req.body ?? {});
    if (body.assignmentId) {
      const assignment = await prisma.incidentAssignment.findUnique({
        where: { id: body.assignmentId },
      });
      if (!assignment) throw new ApiError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment not found.');
      const result = await acceptAssignment(assignment.id, assignment.volunteerId);
      return res.json(result);
    }
    const result = await autoAcceptAssignment();
    if (!result) throw new ApiError(409, 'NO_ALERT', 'No active alert to accept.');
    res.json(result);
  })
);

api.post(
  '/demo/reset',
  adminRequired,
  asyncHandler(async (_req, res) => {
    demoEnabled();
    await resetDemo();
    res.json({ ok: true });
  })
);

// Manual "re-dispatch" helper for rehearsal.
api.post(
  '/demo/dispatch/:id',
  adminRequired,
  asyncHandler(async (req, res) => {
    demoEnabled();
    const incident = await getIncidentFull(req.params.id);
    if (!incident) throw new ApiError(404, 'INCIDENT_NOT_FOUND', 'Incident not found.');
    const ok = await dispatchWave(incident.id, Math.max(1, incident.wave));
    res.json({ ok });
  })
);

function safeJsonArray(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
