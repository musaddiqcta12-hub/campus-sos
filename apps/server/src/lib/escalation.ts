import { prisma } from '../db';
import { escalateIncident } from '../services/incidents';

export function nextEscalationStep(
  wave: number,
  maxWaves: number
): { action: 'DISPATCH_WAVE'; wave: number } | { action: 'NOTIFY_SECURITY' } {
  if (wave < maxWaves) return { action: 'DISPATCH_WAVE', wave: wave + 1 };
  return { action: 'NOTIFY_SECURITY' };
}

export async function runEscalationTick(now: Date = new Date()): Promise<number> {
  const due = await prisma.incident.findMany({
    where: { status: 'ALERTING', waveDeadlineAt: { lte: now } },
    select: { id: true },
    take: 25,
  });

  for (const incident of due) {
    try {
      await escalateIncident(incident.id);
    } catch (err) {
      console.error('[escalation] failed for', incident.id, err);
    }
  }

  return due.length;
}

export function startEscalationSweeper(): () => void {
  const timer = setInterval(() => {
    runEscalationTick().catch((err) => console.error('[escalation] tick failed', err));
  }, 1000);
  return () => clearInterval(timer);
}
