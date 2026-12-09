import { createHash, randomBytes, randomInt } from 'crypto';
import { env } from '../env';
import { prisma } from '../db';
import {
  DEDUPE_WINDOW_MS,
  FALSE_ALARM_BLOCK_MS,
  FALSE_ALARM_BLOCK_THRESHOLD,
  FALSE_ALARM_CANCEL_WINDOW_MS,
  MAX_NOTE_LENGTH,
  PUBLIC_ID_ALPHABET,
  REPORTER_RATE_MAX,
  REPORTER_RATE_WINDOW_MS,
} from '../constants';
import { ApiError } from '../lib/http';
import { etaSeconds, haversineMeters } from '../lib/geo';
import { chooseBestKit, rankVolunteers, RankCandidate } from '../lib/matching';
import { INCIDENT_INCLUDE, adminIncident, publicIncident, volunteerAlert } from '../lib/serializers';
import { emitIncidentUpdate, emitToAdmins, emitToUser } from '../lib/realtime';
import { sendPushToUser } from '../lib/push';
import { resetRateLimits } from '../lib/rateLimit';

type AnyIncident = any;

const lockChains = new Map<string, Promise<unknown>>();

async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = lockChains.get(key) ?? Promise.resolve();
  const run = previous.then(fn, fn);
  lockChains.set(
    key,
    run.catch(() => undefined)
  );
  return run;
}

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function newPublicId() {
  let out = '';
  for (let i = 0; i < 6; i++) out += PUBLIC_ID_ALPHABET[randomInt(PUBLIC_ID_ALPHABET.length)];
  return out;
}

function newAccessToken() {
  return randomBytes(24).toString('base64url');
}

async function audit(
  incidentId: string | null,
  actorType: string,
  actorId: string | null,
  action: string,
  meta?: Record<string, unknown>
) {
  await prisma.auditLog.create({
    data: {
      incidentId,
      actorType,
      actorId,
      action,
      meta: meta ? JSON.stringify(meta) : null,
    },
  });
}

export async function getIncidentFull(id: string): Promise<AnyIncident> {
  return prisma.incident.findUnique({ where: { id }, include: INCIDENT_INCLUDE });
}

export async function getIncidentByPublicId(publicId: string): Promise<AnyIncident> {
  return prisma.incident.findUnique({ where: { publicId }, include: INCIDENT_INCLUDE });
}

export async function verifyIncidentToken(
  incident: AnyIncident,
  token: string | undefined
): Promise<boolean> {
  if (!incident || !token) return false;
  const hash = sha256(token);
  if (incident.accessTokenHash === hash) return true;

  const access = await prisma.incidentAccess.findUnique({
    where: { tokenHash: hash },
    select: { incidentId: true },
  });
  return access?.incidentId === incident.id;
}

export async function createIncident(input: {
  zoneCode: string;
  type: string;
  note?: string;
  lang?: string;
  clientId?: string;
  ipHash: string;
}) {
  const zone = await prisma.zone.findUnique({
    where: { code: input.zoneCode },
    include: { building: true },
  });
  if (!zone) throw new ApiError(404, 'ZONE_NOT_FOUND', 'That QR zone does not exist.');

  const note = (input.note ?? '').trim().slice(0, MAX_NOTE_LENGTH) || null;
  const clientId = (input.clientId ?? '').trim().slice(0, 80) || randomBytes(12).toString('hex');

  const stat = await prisma.reporterStat.findUnique({ where: { ipHash: input.ipHash } });
  if (stat?.blockedUntil && stat.blockedUntil.getTime() > Date.now()) {
    throw new ApiError(403, 'REPORTER_BLOCKED', 'Too many false alarms. Contact campus security.');
  }

  // Campus-wide dedupe: two bystanders reporting the same zone + type within
  // two minutes must join one incident, not alert 6+ volunteers.
  const existing = await prisma.incident.findFirst({
    where: {
      zoneId: zone.id,
      type: input.type,
      status: { in: ['OPEN', 'ALERTING', 'ACCEPTED', 'ESCALATED'] },
      createdAt: { gte: new Date(Date.now() - DEDUPE_WINDOW_MS) },
    },
    orderBy: { createdAt: 'desc' },
    include: INCIDENT_INCLUDE,
  });

  if (existing) {
    const accessCount = await prisma.incidentAccess.count({
      where: {
        incidentId: existing.id,
        createdAt: { gte: new Date(Date.now() - DEDUPE_WINDOW_MS) },
      },
    });
    if (accessCount >= 8) {
      throw new ApiError(429, 'RATE_LIMITED', 'Too many reporters for this incident. Try again shortly.', {
        retryAfterSeconds: 30,
      });
    }

    const token = newAccessToken();
    await prisma.incidentAccess.create({
      data: {
        incidentId: existing.id,
        tokenHash: sha256(token),
        clientId,
      },
    });
    const full = await getIncidentFull(existing.id);
    return {
      incident: publicIncident(full),
      accessToken: token,
      deduped: true,
      joinedExisting: existing.reporterClientId !== clientId,
    };
  }

  // Rate limit from the database so it survives restarts and works across
  // multiple API instances (the in-memory map alone was bypassable).
  const recentIncidents = await prisma.incident.count({
    where: {
      reporterIpHash: input.ipHash,
      createdAt: { gte: new Date(Date.now() - REPORTER_RATE_WINDOW_MS) },
    },
  });
  if (recentIncidents >= REPORTER_RATE_MAX) {
    throw new ApiError(429, 'RATE_LIMITED', 'Too many alerts. Please wait before reporting again.', {
      retryAfterSeconds: Math.ceil(REPORTER_RATE_WINDOW_MS / 1000),
    });
  }

  const token = newAccessToken();
  let created: any = null;

  for (let attempt = 0; attempt < 6 && !created; attempt++) {
    try {
      created = await prisma.incident.create({
        data: {
          publicId: newPublicId(),
          accessTokenHash: sha256(token),
          type: input.type,
          note,
          zoneId: zone.id,
          buildingId: zone.buildingId,
          floor: zone.floor,
          lat: zone.lat,
          lng: zone.lng,
          reporterLang: input.lang ?? 'en',
          reporterIpHash: input.ipHash,
          reporterClientId: clientId,
        },
      });
    } catch (err: any) {
      if (err?.code !== 'P2002') throw err;
    }
  }

  if (!created) throw new ApiError(500, 'ID_COLLISION', 'Could not create incident. Try again.');

  await prisma.reporterStat.upsert({
    where: { ipHash: input.ipHash },
    create: { ipHash: input.ipHash, incidents: 1, lastIncidentAt: new Date() },
    update: { incidents: { increment: 1 }, lastIncidentAt: new Date() },
  });

  await audit(created.id, 'REPORTER', null, 'INCIDENT_CREATED', {
    type: input.type,
    zone: zone.code,
    lang: input.lang ?? 'en',
  });

  await dispatchWave(created.id, 1);
  const full = await getIncidentFull(created.id);
  emitToAdmins('incident:new', { incident: adminIncident(full) });

  return { incident: publicIncident(full), accessToken: token, deduped: false };
}

export async function dispatchWave(incidentId: string, wave: number): Promise<boolean> {
  const incident = await getIncidentFull(incidentId);
  if (!incident) return false;
  if (incident.status !== 'OPEN' && incident.status !== 'ALERTING') return false;

  await prisma.incidentAssignment.updateMany({
    where: { incidentId, status: 'ALERTED' },
    data: { status: 'TIMEOUT' },
  });

  const existing = await prisma.incidentAssignment.findMany({
    where: { incidentId },
    select: { volunteerId: true },
  });

  const volunteers = await prisma.user.findMany({
    where: {
      role: { in: ['VOLUNTEER', 'SECURITY'] },
      isAvailable: true,
      lastLat: { not: null },
      lastLng: { not: null },
    },
    include: {
      assignments: {
        where: {
          status: { in: ['ALERTED', 'ACCEPTED'] },
          incident: { status: { in: ['ALERTING', 'ACCEPTED', 'ESCALATED'] } },
        },
        select: { id: true },
      },
    },
  });

  const candidates: RankCandidate[] = volunteers.map((v) => ({
    id: v.id,
    name: v.name,
    training: v.training,
    lastLat: v.lastLat,
    lastLng: v.lastLng,
    lastFloor: v.lastFloor,
    lastLocationAt: v.lastLocationAt,
    activeLoad: v.assignments.length,
  }));

  const ranked = rankVolunteers(
    candidates,
    { lat: incident.lat, lng: incident.lng, floor: incident.floor },
    {
      excludeIds: existing.map((e) => e.volunteerId),
      limit: env.waveSize,
      now: new Date(),
    }
  );

  if (ranked.length === 0) {
    await notifySecurity(incidentId);
    return false;
  }

  const deadline = new Date(Date.now() + env.waveTimeoutMs);

  const rows = await prisma.$transaction(async (tx) => {
    const createdRows: any[] = [];
    for (const c of ranked) {
      createdRows.push(
        await tx.incidentAssignment.create({
          data: {
            incidentId,
            volunteerId: c.id,
            wave,
            distanceMeters: c.distanceMeters,
            etaSeconds: c.etaSeconds,
          },
        })
      );
    }
    await tx.incident.update({
      where: { id: incidentId },
      data: { status: 'ALERTING', wave, waveDeadlineAt: deadline },
    });
    await tx.auditLog.create({
      data: {
        incidentId,
        actorType: 'SYSTEM',
        action: 'WAVE_ALERTED',
        meta: JSON.stringify({ wave, count: createdRows.length }),
      },
    });
    return createdRows;
  });

  const full = await getIncidentFull(incidentId);

  for (const row of rows) {
    const candidate = ranked.find((r) => r.id === row.volunteerId);
    const alertPayload = volunteerAlert({
      id: row.id,
      wave,
      distanceMeters: row.distanceMeters,
      etaSeconds: row.etaSeconds,
      incident: full,
    });
    emitToUser(row.volunteerId, 'alert:new', alertPayload);
    sendPushToUser(row.volunteerId, {
      title: `🚨 ${full.type} emergency · ${full.zone.building.name}`,
      body: `${full.zone.name} · ${candidate?.distanceMeters ?? row.distanceMeters} m away · tap to respond`,
      url: `/volunteer/alert/${row.id}`,
      tag: full.publicId,
    }).catch(() => undefined);
  }

  emitIncidentUpdate(incidentId, publicIncident(full), adminIncident(full));
  if (wave > 1) {
    emitToAdmins('incident:new', { incident: adminIncident(full) });
  }
  return true;
}

async function queueSms(incidentId: string, toPhone: string, body: string) {
  const provider = env.twilioAccountSid && env.twilioAuthToken && env.twilioFrom ? 'TWILIO' : 'MOCK';
  const row = await prisma.smsOutbox.create({
    data: { incidentId, toPhone, body, provider, status: 'QUEUED' },
  });

  if (provider === 'MOCK') {
    console.log(`[sms:mock] ${toPhone} :: ${body}`);
    await prisma.smsOutbox.update({
      where: { id: row.id },
      data: { status: 'SENT', sentAt: new Date() },
    });
    return;
  }

  try {
    const form = new URLSearchParams({ To: toPhone, From: env.twilioFrom, Body: body });
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${env.twilioAccountSid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(
            `${env.twilioAccountSid}:${env.twilioAuthToken}`
          ).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      }
    );
    await prisma.smsOutbox.update({
      where: { id: row.id },
      data: { status: response.ok ? 'SENT' : 'FAILED', sentAt: new Date() },
    });
  } catch (err) {
    console.error('[sms] send failed', err);
    await prisma.smsOutbox.update({ where: { id: row.id }, data: { status: 'FAILED' } });
  }
}

async function notifySecurity(incidentId: string) {
  const incident = await getIncidentFull(incidentId);
  if (!incident) return false;

  const updated = await prisma.incident.updateMany({
    where: { id: incidentId, status: 'ALERTING' },
    data: { status: 'ESCALATED', escalatedAt: new Date(), waveDeadlineAt: null },
  });
  if (updated.count === 0) return false;

  const body =
    `CampusSOS ESCALATION ${incident.publicId}: ${incident.type} at ` +
    `${incident.zone.building.name}, ${incident.zone.name} (Floor ${incident.floor}). ` +
    `No volunteer accepted. Respond immediately.`;

  await queueSms(incidentId, env.securityPhone, body);
  await queueSms(incidentId, env.ambulancePhone, body);
  await audit(incidentId, 'SYSTEM', null, 'ESCALATED', {
    securityPhone: env.securityPhone,
    ambulancePhone: env.ambulancePhone,
  });

  const full = await getIncidentFull(incidentId);
  emitIncidentUpdate(incidentId, publicIncident(full), adminIncident(full));
  return true;
}

export async function forceEscalateToSecurity(incidentId: string) {
  return notifySecurity(incidentId);
}

export async function escalateIncident(
  incidentId: string
): Promise<{ action: 'DISPATCHED' | 'NOTIFIED_SECURITY' | 'NONE' }> {
  return withLock(`incident:${incidentId}`, async () => {
    const incident = await getIncidentFull(incidentId);
    if (!incident || incident.status !== 'ALERTING') return { action: 'NONE' };

    await prisma.incidentAssignment.updateMany({
      where: { incidentId, status: 'ALERTED' },
      data: { status: 'TIMEOUT' },
    });

    if (incident.wave < env.maxWaves) {
      const dispatched = await dispatchWave(incidentId, incident.wave + 1);
      return { action: dispatched ? 'DISPATCHED' : 'NOTIFIED_SECURITY' };
    }

    await notifySecurity(incidentId);
    return { action: 'NOTIFIED_SECURITY' };
  });
}

function buildRoute(incident: AnyIncident, assignment: any) {
  const victim = { lat: incident.lat, lng: incident.lng, floor: incident.floor };
  const volunteer = {
    lat: assignment.volunteer?.lastLat ?? victim.lat,
    lng: assignment.volunteer?.lastLng ?? victim.lng,
    floor: assignment.volunteer?.lastFloor ?? victim.floor,
  };
  const kit = incident.assignedKit;
  const steps: string[] = [];

  let kitDistance = 0;
  let victimDistance = 0;
  let totalDistance = 0;

  if (kit) {
    kitDistance = Math.round(
      haversineMeters(
        { lat: volunteer.lat, lng: volunteer.lng },
        { lat: kit.lat, lng: kit.lng }
      )
    );
    victimDistance = Math.round(
      haversineMeters({ lat: kit.lat, lng: kit.lng }, { lat: victim.lat, lng: victim.lng })
    );
    totalDistance = kitDistance + victimDistance;

    if (volunteer.floor !== kit.floor) {
      steps.push(`Take the stairs from Floor ${volunteer.floor} to Floor ${kit.floor}`);
    }
    steps.push(`Pick up ${kit.label} (${kit.code}) · ${kitDistance} m`);
    if (kit.floor !== victim.floor) {
      steps.push(`Take the stairs from Floor ${kit.floor} to Floor ${victim.floor}`);
    }
    steps.push(`Reach ${incident.zone.name} · ${victimDistance} m`);
  } else {
    victimDistance = Math.round(
      haversineMeters(
        { lat: volunteer.lat, lng: volunteer.lng },
        { lat: victim.lat, lng: victim.lng }
      )
    );
    totalDistance = victimDistance;
    steps.push(`Reach ${incident.zone.name} directly · ${victimDistance} m`);
  }

  return {
    assignmentId: assignment.id,
    kit: kit
      ? {
          code: kit.code,
          label: kit.label,
          floor: kit.floor,
          lat: kit.lat,
          lng: kit.lng,
          mapX: kit.mapX,
          mapY: kit.mapY,
          distanceMeters: kitDistance,
        }
      : null,
    victim: {
      lat: victim.lat,
      lng: victim.lng,
      zone: {
        code: incident.zone.code,
        name: incident.zone.name,
        building: incident.zone.building.name,
        floor: incident.floor,
      },
      distanceMeters: victimDistance,
    },
    totalDistanceMeters: totalDistance,
    totalEtaSeconds: etaSeconds(totalDistance) + (kit ? 10 : 0),
    steps,
  };
}

export async function acceptAssignment(assignmentId: string, userId: string) {
  const initial = await prisma.incidentAssignment.findUnique({
    where: { id: assignmentId },
    select: { incidentId: true },
  });
  if (!initial) throw new ApiError(404, 'ASSIGNMENT_NOT_FOUND', 'Alert not found.');

  return withLock(`incident:${initial.incidentId}`, async () => {
    const incident = await getIncidentFull(initial.incidentId);
    const assignment = incident?.assignments.find((a: any) => a.id === assignmentId);
    if (!incident || !assignment) throw new ApiError(404, 'ASSIGNMENT_NOT_FOUND', 'Alert not found.');
    if (assignment.volunteerId !== userId) {
      throw new ApiError(403, 'FORBIDDEN', 'This alert belongs to another volunteer.');
    }

    if (assignment.status === 'ACCEPTED') {
      return {
        assignment: { id: assignment.id, status: assignment.status },
        incident: publicIncident(incident),
        admin: adminIncident(incident),
        route: buildRoute(incident, assignment),
      };
    }

    if (assignment.status !== 'ALERTED') {
      throw new ApiError(409, 'CONFLICT', 'This alert is no longer active.');
    }
    if (incident.status !== 'ALERTING' && incident.status !== 'ESCALATED') {
      throw new ApiError(409, 'CONFLICT', 'This incident was already handled.');
    }

    const volunteer = assignment.volunteer;
    const victim = { lat: incident.lat, lng: incident.lng, floor: incident.floor };
    const volunteerLoc = {
      lat: volunteer.lastLat ?? victim.lat,
      lng: volunteer.lastLng ?? victim.lng,
      floor: volunteer.lastFloor ?? victim.floor,
    };

    const kits = await prisma.kit.findMany({
      where: { buildingId: incident.buildingId, status: { not: 'MISSING' } },
    });
    const choice = chooseBestKit(kits as any, volunteerLoc, victim);

    await prisma.$transaction(async (tx) => {
      const claimed = await tx.incidentAssignment.updateMany({
        where: { id: assignmentId, status: 'ALERTED' },
        data: { status: 'ACCEPTED', respondedAt: new Date() },
      });
      if (claimed.count === 0) throw new ApiError(409, 'CONFLICT', 'Another volunteer just accepted.');

      const now = new Date();
      const applied = await tx.incident.updateMany({
        where: { id: incident.id, status: { in: ['ALERTING', 'ESCALATED'] } },
        data: {
          status: 'ACCEPTED',
          acceptedAt: now,
          acceptedByUserId: userId,
          assignedKitId: choice?.kit.id ?? null,
          waveDeadlineAt: null,
          responseSeconds: Math.max(0, Math.round((now.getTime() - incident.createdAt.getTime()) / 1000)),
        },
      });
      if (applied.count === 0) throw new ApiError(409, 'CONFLICT', 'This incident was already handled.');

      await tx.incidentAssignment.updateMany({
        where: { incidentId: incident.id, status: 'ALERTED', id: { not: assignmentId } },
        data: { status: 'CANCELLED' },
      });

      await tx.auditLog.create({
        data: {
          incidentId: incident.id,
          actorType: 'VOLUNTEER',
          actorId: userId,
          action: 'VOLUNTEER_ACCEPTED',
          meta: JSON.stringify({ name: volunteer.name }),
        },
      });
    });

    for (const other of incident.assignments) {
      if (other.status === 'ALERTED' && other.id !== assignmentId) {
        emitToUser(other.volunteerId, 'alert:cancelled', {
          assignmentId: other.id,
          reason: 'ACCEPTED_BY_OTHER',
        });
      }
    }

    const full = await getIncidentFull(incident.id);
    const accepted = full.assignments.find((a: any) => a.id === assignmentId);
    emitIncidentUpdate(incident.id, publicIncident(full), adminIncident(full));

    return {
      assignment: { id: accepted.id, status: accepted.status },
      incident: publicIncident(full),
      admin: adminIncident(full),
      route: buildRoute(full, accepted),
    };
  });
}

export async function declineAssignment(assignmentId: string, userId: string) {
  const assignment = await prisma.incidentAssignment.findUnique({
    where: { id: assignmentId },
    include: { incident: true, volunteer: true },
  });
  if (!assignment) throw new ApiError(404, 'ASSIGNMENT_NOT_FOUND', 'Alert not found.');
  if (assignment.volunteerId !== userId) throw new ApiError(403, 'FORBIDDEN', 'Not your alert.');
  if (assignment.status !== 'ALERTED') {
    return { ok: true, escalated: false, alreadyHandled: true };
  }

  await prisma.incidentAssignment.update({
    where: { id: assignmentId },
    data: { status: 'DECLINED', respondedAt: new Date() },
  });
  await audit(assignment.incidentId, 'VOLUNTEER', userId, 'DECLINED', {
    name: assignment.volunteer.name,
  });

  const remaining = await prisma.incidentAssignment.count({
    where: { incidentId: assignment.incidentId, status: 'ALERTED' },
  });

  let escalated = false;
  if (remaining === 0 && assignment.incident.status === 'ALERTING') {
    const result = await escalateIncident(assignment.incidentId);
    escalated = result.action !== 'NONE';
  }

  const full = await getIncidentFull(assignment.incidentId);
  if (full) emitIncidentUpdate(full.id, publicIncident(full), adminIncident(full));

  return { ok: true, escalated };
}

export async function getRouteForAssignment(assignmentId: string, userId: string) {
  const assignment = await prisma.incidentAssignment.findUnique({
    where: { id: assignmentId },
    include: {
      volunteer: true,
      incident: { include: INCIDENT_INCLUDE },
    },
  });
  if (!assignment) throw new ApiError(404, 'ASSIGNMENT_NOT_FOUND', 'Alert not found.');
  if (assignment.volunteerId !== userId) throw new ApiError(403, 'FORBIDDEN', 'Not your alert.');
  return buildRoute(assignment.incident, assignment);
}

export async function getAssignmentDetail(assignmentId: string, userId: string) {
  const assignment = await prisma.incidentAssignment.findUnique({
    where: { id: assignmentId },
    include: {
      volunteer: true,
      incident: { include: INCIDENT_INCLUDE },
    },
  });
  if (!assignment) throw new ApiError(404, 'ASSIGNMENT_NOT_FOUND', 'Alert not found.');
  if (assignment.volunteerId !== userId) throw new ApiError(403, 'FORBIDDEN', 'Not your alert.');

  return {
    assignment: {
      id: assignment.id,
      status: assignment.status,
      wave: assignment.wave,
      distanceMeters: assignment.distanceMeters,
      etaSeconds: assignment.etaSeconds,
      respondedAt: assignment.respondedAt?.toISOString() ?? null,
    },
    alert: volunteerAlert(assignment),
    incident: publicIncident(assignment.incident),
    route: assignment.status === 'ACCEPTED' ? buildRoute(assignment.incident, assignment) : null,
  };
}

export async function resolveIncident(
  incidentId: string,
  outcome: 'RESOLVED' | 'FALSE_ALARM',
  actor: { id: string; role: string }
) {
  const incident = await getIncidentFull(incidentId);
  if (!incident) throw new ApiError(404, 'INCIDENT_NOT_FOUND', 'Incident not found.');
  if (incident.status === 'CANCELLED') throw new ApiError(409, 'CONFLICT', 'Incident already cancelled.');

  const now = new Date();
  await prisma.incident.update({
    where: { id: incidentId },
    data: { status: 'RESOLVED', resolvedAt: now, waveDeadlineAt: null },
  });
  await prisma.incidentAssignment.updateMany({
    where: { incidentId, status: 'ALERTED' },
    data: { status: 'CANCELLED' },
  });

  if (outcome === 'FALSE_ALARM') {
    await audit(incidentId, 'ADMIN', actor.id, 'FALSE_ALARM', { role: actor.role });
    if (incident.reporterIpHash) {
      const stat = await prisma.reporterStat.upsert({
        where: { ipHash: incident.reporterIpHash },
        create: {
          ipHash: incident.reporterIpHash,
          falseAlarms: 1,
          lastFalseAlarmAt: now,
        },
        update: { falseAlarms: { increment: 1 }, lastFalseAlarmAt: now },
      });
      if (stat.falseAlarms >= FALSE_ALARM_BLOCK_THRESHOLD) {
        await prisma.reporterStat.update({
          where: { ipHash: incident.reporterIpHash },
          data: { blockedUntil: new Date(Date.now() + FALSE_ALARM_BLOCK_MS) },
        });
      }
    }
  } else {
    await audit(incidentId, 'ADMIN', actor.id, 'RESOLVED', { role: actor.role });
  }

  const full = await getIncidentFull(incidentId);
  emitIncidentUpdate(incidentId, publicIncident(full), adminIncident(full));
  return publicIncident(full);
}

export async function cancelIncident(publicId: string, token: string, ipHash?: string) {
  const incident = await getIncidentByPublicId(publicId);
  if (!incident) throw new ApiError(404, 'INCIDENT_NOT_FOUND', 'Incident not found.');
  if (!(await verifyIncidentToken(incident, token))) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Invalid incident token.');
  }
  if (!['OPEN', 'ALERTING', 'ESCALATED'].includes(incident.status)) {
    throw new ApiError(409, 'CONFLICT', 'A responder is already on the way. Contact security to cancel.');
  }

  await prisma.incident.update({
    where: { id: incident.id },
    data: { status: 'CANCELLED', resolvedAt: new Date(), waveDeadlineAt: null },
  });
  await prisma.incidentAssignment.updateMany({
    where: { incidentId: incident.id, status: 'ALERTED' },
    data: { status: 'CANCELLED' },
  });
  await audit(incident.id, 'REPORTER', null, 'CANCELLED');

  const elapsed = Date.now() - incident.createdAt.getTime();
  if (ipHash && elapsed < FALSE_ALARM_CANCEL_WINDOW_MS) {
    const stat = await prisma.reporterStat.upsert({
      where: { ipHash },
      create: { ipHash, falseAlarms: 1, lastFalseAlarmAt: new Date() },
      update: { falseAlarms: { increment: 1 }, lastFalseAlarmAt: new Date() },
    });
    if (stat.falseAlarms >= FALSE_ALARM_BLOCK_THRESHOLD) {
      await prisma.reporterStat.update({
        where: { ipHash },
        data: { blockedUntil: new Date(Date.now() + FALSE_ALARM_BLOCK_MS) },
      });
    }
  }

  for (const assignment of incident.assignments) {
    if (assignment.status === 'ALERTED') {
      emitToUser(assignment.volunteerId, 'alert:cancelled', {
        assignmentId: assignment.id,
        reason: 'CANCELLED_BY_REPORTER',
      });
    }
  }

  const full = await getIncidentFull(incident.id);
  emitIncidentUpdate(incident.id, publicIncident(full), adminIncident(full));
  return publicIncident(full);
}

export async function activeAssignmentsForVolunteer(userId: string) {
  const rows = await prisma.incidentAssignment.findMany({
    where: {
      volunteerId: userId,
      status: { in: ['ALERTED', 'ACCEPTED'] },
      incident: { status: { in: ['ALERTING', 'ACCEPTED', 'ESCALATED'] } },
    },
    include: {
      volunteer: true,
      incident: { include: INCIDENT_INCLUDE },
    },
    orderBy: { alertedAt: 'desc' },
  });

  return rows.map((row) => ({
    ...volunteerAlert(row),
    status: row.status,
  }));
}

export async function autoAcceptAssignment(incidentId?: string) {
  const row = await prisma.incidentAssignment.findFirst({
    where: {
      status: 'ALERTED',
      ...(incidentId ? { incidentId } : {}),
      incident: { status: { in: ['ALERTING', 'ESCALATED'] } },
    },
    orderBy: { alertedAt: 'asc' },
    include: { volunteer: true },
  });
  if (!row) return null;
  const result = await acceptAssignment(row.id, row.volunteerId);
  return { assignmentId: row.id, volunteerName: row.volunteer.name, ...result };
}

export async function moveVolunteers() {
  const zones = await prisma.zone.findMany({ include: { building: true } });
  const volunteers = await prisma.user.findMany({
    where: { role: { in: ['VOLUNTEER', 'SECURITY'] }, isAvailable: true },
  });

  for (const v of volunteers) {
    const zone = zones[Math.floor(Math.random() * zones.length)];
    await prisma.user.update({
      where: { id: v.id },
      data: {
        lastLat: zone.lat,
        lastLng: zone.lng,
        lastFloor: zone.floor,
        lastZoneId: zone.id,
        lastLocationAt: new Date(),
      },
    });
    emitToAdmins('admin:presence', {
      userId: v.id,
      name: v.name,
      isAvailable: true,
      lat: zone.lat,
      lng: zone.lng,
      floor: zone.floor,
      at: new Date().toISOString(),
    });
  }

  return volunteers.length;
}

export async function resetDemo() {
  await prisma.pushSubscription.deleteMany({ where: {} });
  await prisma.auditLog.deleteMany({ where: {} });
  await prisma.smsOutbox.deleteMany({ where: {} });
  await prisma.incidentAssignment.deleteMany({ where: {} });
  await prisma.incidentAccess.deleteMany({ where: {} });
  await prisma.incident.deleteMany({ where: {} });
  await prisma.reporterStat.deleteMany({ where: {} });
  resetRateLimits();

  const volunteers = await prisma.user.findMany({
    where: { role: 'VOLUNTEER' },
  });
  volunteers.sort((a, b) => {
    const na = Number(a.email.match(/(\d+)@/)?.[1] ?? 0);
    const nb = Number(b.email.match(/(\d+)@/)?.[1] ?? 0);
    return na - nb;
  });
  const zones = await prisma.zone.findMany();
  const engF2 = zones.filter((z) => z.code.startsWith('ENG-F2')).sort((a, b) => a.code.localeCompare(b.code));
  const nonEng = zones.filter((z) => !z.code.startsWith('ENG'));
  for (let i = 0; i < volunteers.length; i++) {
    const zone = i < 3 && engF2[i] ? engF2[i] : nonEng[(i * 3) % nonEng.length];
    await prisma.user.update({
      where: { id: volunteers[i].id },
      data: {
        isAvailable: i < 14,
        lastLat: zone.lat,
        lastLng: zone.lng,
        lastFloor: zone.floor,
        lastZoneId: zone.id,
        lastLocationAt: new Date(),
      },
    });
  }
  await prisma.user.updateMany({
    where: { role: 'SECURITY' },
    data: { isAvailable: false },
  });
}
