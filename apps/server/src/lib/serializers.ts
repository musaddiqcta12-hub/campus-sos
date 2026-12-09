import { etaSeconds, haversineMeters, shortName } from './geo';

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function timelineLabel(log: any): string {
  const meta = log.meta ? safeJson(log.meta) : {};
  switch (log.action) {
    case 'INCIDENT_CREATED':
      return 'Emergency reported';
    case 'WAVE_ALERTED':
      return `${meta.count ?? 3} helper${Number(meta.count) === 1 ? '' : 's'} alerted`;
    case 'VOLUNTEER_ACCEPTED':
      return `${meta.name ?? 'A volunteer'} accepted`;
    case 'ESCALATED':
      return 'Campus security & ambulance notified';
    case 'RESOLVED':
      return 'Incident resolved';
    case 'CANCELLED':
      return 'Alert cancelled by reporter';
    case 'FALSE_ALARM':
      return 'Marked as false alarm';
    case 'DECLINED':
      return `${meta.name ?? 'A volunteer'} declined`;
    default:
      return log.action;
  }
}

function safeJson(value: string): any {
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

export function publicIncident(inc: any) {
  const assignments: any[] = inc.assignments ?? [];
  const acceptedAssignment = assignments.find((a) => a.status === 'ACCEPTED');
  const acceptedBy = inc.acceptedBy ?? acceptedAssignment?.volunteer ?? null;
  const kit = inc.assignedKit ?? null;

  const kitDistance =
    kit && acceptedBy?.lastLat != null && acceptedBy?.lastLng != null
      ? Math.round(
          haversineMeters(
            { lat: acceptedBy.lastLat, lng: acceptedBy.lastLng },
            { lat: kit.lat, lng: kit.lng }
          )
        )
      : null;

  let acceptedEta = acceptedAssignment?.etaSeconds ?? 60;
  if (kit && acceptedBy?.lastLat != null && acceptedBy?.lastLng != null) {
    const routeDistance =
      haversineMeters(
        { lat: acceptedBy.lastLat, lng: acceptedBy.lastLng },
        { lat: kit.lat, lng: kit.lng }
      ) + haversineMeters({ lat: kit.lat, lng: kit.lng }, { lat: inc.lat, lng: inc.lng });
    acceptedEta = etaSeconds(routeDistance) + 10;
  }

  const timeline = (inc.auditLogs ?? [])
    .filter((l: any) => l.action !== 'LOCATION_UPDATE')
    .map((l: any) => ({ at: iso(l.createdAt) as string, label: timelineLabel(l) }));

  if (timeline.length === 0) {
    timeline.push({ at: iso(inc.createdAt) as string, label: 'Emergency reported' });
  }

  return {
    publicId: inc.publicId,
    type: inc.type,
    status: inc.status,
    note: inc.note ?? null,
    createdAt: iso(inc.createdAt),
    zone: {
      code: inc.zone?.code ?? '',
      name: inc.zone?.name ?? '',
      building: inc.zone?.building?.name ?? inc.building?.name ?? '',
      floor: inc.floor,
    },
    wave: inc.wave,
    waveDeadlineAt: inc.status === 'ALERTING' ? iso(inc.waveDeadlineAt) : null,
    helpersAlerted: assignments.filter((a) => a.status !== 'CANCELLED' || a.wave === inc.wave).length,
    helpersAccepted: assignments.filter((a) => a.status === 'ACCEPTED').length,
    accepted: acceptedBy
      ? {
          name: shortName(acceptedBy.name),
          training: acceptedBy.training ?? 'BASIC',
          etaSeconds: acceptedEta,
        }
      : null,
    kit: kit
      ? {
          code: kit.code,
          label: kit.label,
          floor: kit.floor,
          distanceMeters: kitDistance ?? 0,
        }
      : null,
    escalatedAt: iso(inc.escalatedAt),
    resolvedAt: iso(inc.resolvedAt),
    responseSeconds: inc.responseSeconds ?? null,
    timeline,
    serverTime: new Date().toISOString(),
  };
}

export function adminIncident(inc: any) {
  const pub = publicIncident(inc);
  return {
    id: inc.id,
    ...pub,
    buildingId: inc.buildingId,
    floor: inc.floor,
    lat: inc.lat,
    lng: inc.lng,
    reporterIpHash: inc.reporterIpHash ?? null,
    assignments: (inc.assignments ?? []).map((a: any) => ({
      id: a.id,
      volunteerId: a.volunteerId,
      name: a.volunteer?.name ?? 'Unknown',
      training: a.volunteer?.training ?? 'BASIC',
      wave: a.wave,
      status: a.status,
      distanceMeters: a.distanceMeters,
      etaSeconds: a.etaSeconds,
      alertedAt: iso(a.alertedAt),
      respondedAt: iso(a.respondedAt),
      lat: a.volunteer?.lastLat ?? null,
      lng: a.volunteer?.lastLng ?? null,
      floor: a.volunteer?.lastFloor ?? null,
    })),
  };
}

export function volunteerAlert(assignment: any) {
  const inc = assignment.incident;
  return {
    assignmentId: assignment.id,
    wave: assignment.wave,
    expiresAt: iso(inc.waveDeadlineAt) ?? new Date(Date.now() + 20_000).toISOString(),
    incident: {
      publicId: inc.publicId,
      type: inc.type,
      note: inc.note ?? null,
      zone: {
        code: inc.zone?.code ?? '',
        name: inc.zone?.name ?? '',
        building: inc.zone?.building?.name ?? inc.building?.name ?? '',
        floor: inc.floor,
      },
      distanceMeters: assignment.distanceMeters,
      etaSeconds: assignment.etaSeconds,
    },
  };
}

export const INCIDENT_INCLUDE = {
  zone: { include: { building: true } },
  building: true,
  assignedKit: true,
  acceptedBy: true,
  assignments: {
    include: { volunteer: true },
    orderBy: { alertedAt: 'asc' as const },
  },
  auditLogs: { orderBy: { createdAt: 'asc' as const } },
};
