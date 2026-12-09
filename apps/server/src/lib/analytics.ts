import { BASELINE_RESPONSE_SECONDS } from '../constants';
import { prisma } from '../db';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[index];
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function getAnalytics(days = 7) {
  const safeDays = Math.min(90, Math.max(1, days));
  const since = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);

  const incidents = await prisma.incident.findMany({
    where: { createdAt: { gte: since }, status: { not: 'CANCELLED' } },
    select: {
      type: true,
      status: true,
      responseSeconds: true,
      createdAt: true,
    },
  });

  const responseTimes = incidents
    .map((i) => i.responseSeconds)
    .filter((v): v is number => typeof v === 'number')
    .sort((a, b) => a - b);

  const avg = responseTimes.length
    ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
    : 0;

  const byTypeMap = new Map<string, number>();
  for (const incident of incidents) {
    byTypeMap.set(incident.type, (byTypeMap.get(incident.type) ?? 0) + 1);
  }

  const dailyMap = new Map<string, { count: number; total: number; withResponse: number }>();
  for (let i = safeDays - 1; i >= 0; i--) {
    const key = dayKey(new Date(Date.now() - i * 24 * 60 * 60 * 1000));
    dailyMap.set(key, { count: 0, total: 0, withResponse: 0 });
  }
  for (const incident of incidents) {
    const key = dayKey(incident.createdAt);
    const row = dailyMap.get(key) ?? { count: 0, total: 0, withResponse: 0 };
    row.count += 1;
    if (typeof incident.responseSeconds === 'number') {
      row.total += incident.responseSeconds;
      row.withResponse += 1;
    }
    dailyMap.set(key, row);
  }

  const [volunteerTotal, volunteerAvailable, kitTotal, kitOk, kitLow, kitMissing, activeIncidents] =
    await Promise.all([
      prisma.user.count({ where: { role: 'VOLUNTEER' } }),
      prisma.user.count({ where: { role: 'VOLUNTEER', isAvailable: true } }),
      prisma.kit.count(),
      prisma.kit.count({ where: { status: 'OK' } }),
      prisma.kit.count({ where: { status: 'LOW' } }),
      prisma.kit.count({ where: { status: 'MISSING' } }),
      prisma.incident.count({ where: { status: { in: ['ALERTING', 'ACCEPTED', 'ESCALATED'] } } }),
    ]);

  const acceptedCount = incidents.filter((i) => i.responseSeconds != null).length;
  const acceptanceRate = incidents.length ? acceptedCount / incidents.length : 0;

  return {
    windowDays: safeDays,
    totalIncidents: incidents.length,
    avgResponseSeconds: avg,
    p50ResponseSeconds: percentile(responseTimes, 50),
    p90ResponseSeconds: percentile(responseTimes, 90),
    baselineSeconds: BASELINE_RESPONSE_SECONDS,
    improvementPct: avg ? Math.max(0, Math.round((1 - avg / BASELINE_RESPONSE_SECONDS) * 100)) : 0,
    acceptanceRate: Math.round(acceptanceRate * 100) / 100,
    byType: Array.from(byTypeMap.entries()).map(([type, count]) => ({ type, count })),
    daily: Array.from(dailyMap.entries()).map(([date, row]) => ({
      date,
      count: row.count,
      avgResponseSeconds: row.withResponse ? Math.round(row.total / row.withResponse) : 0,
    })),
    volunteers: { total: volunteerTotal, available: volunteerAvailable },
    kits: { total: kitTotal, ok: kitOk, low: kitLow, missing: kitMissing },
    activeIncidents,
  };
}
