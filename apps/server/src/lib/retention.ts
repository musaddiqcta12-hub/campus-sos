import { prisma } from '../db';

const DAY = 24 * 60 * 60 * 1000;

/**
 * Data minimisation job.
 * - Resolved/cancelled incidents are deleted after 30 days (cascade removes
 *   assignments, access tokens, SMS rows and audit entries).
 * - Volunteer coordinates are erased when they go off duty or after 24h of no
 *   heartbeat.
 * - Inactive reporter stats are deleted after 180 days.
 */
export async function runRetention(now: Date = new Date()) {
  const incidentCutoff = new Date(now.getTime() - 30 * DAY);
  const locationCutoff = new Date(now.getTime() - DAY);
  const reporterCutoff = new Date(now.getTime() - 180 * DAY);

  const incidents = await prisma.incident.deleteMany({
    where: {
      status: { in: ['RESOLVED', 'CANCELLED'] },
      resolvedAt: { lte: incidentCutoff },
    },
  });

  const locations = await prisma.user.updateMany({
    where: {
      role: { in: ['VOLUNTEER', 'SECURITY'] },
      OR: [
        { isAvailable: false },
        { lastLocationAt: null },
        { lastLocationAt: { lt: locationCutoff } },
      ],
    },
    data: {
      lastLat: null,
      lastLng: null,
      lastFloor: null,
      lastZoneId: null,
      lastLocationAt: null,
      isAvailable: false,
    },
  });

  const reporters = await prisma.reporterStat.deleteMany({
    where: { lastIncidentAt: { lt: reporterCutoff }, blockedUntil: null },
  });

  return {
    incidents: incidents.count,
    clearedLocations: locations.count,
    reporters: reporters.count,
  };
}

export function startRetentionJob(): () => void {
  const initial = setTimeout(() => {
    runRetention().catch((err) => console.error('[retention] initial run failed', err));
  }, 5_000);
  initial.unref?.();

  const timer = setInterval(() => {
    runRetention().catch((err) => console.error('[retention] run failed', err));
  }, 60 * 60 * 1000);
  timer.unref?.();

  return () => {
    clearTimeout(initial);
    clearInterval(timer);
  };
}
