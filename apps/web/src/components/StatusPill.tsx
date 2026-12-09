import type { IncidentStatus } from '../types';

const STYLES: Record<string, string> = {
  OPEN: 'border-zinc-600 bg-zinc-800/60 text-zinc-200',
  ALERTING: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  ACCEPTED: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  ESCALATED: 'border-sos/50 bg-sos/15 text-red-300',
  RESOLVED: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  CANCELLED: 'border-zinc-600 bg-zinc-800/60 text-zinc-300',
};

const LABELS: Record<string, string> = {
  OPEN: 'Open',
  ALERTING: 'Alerting',
  ACCEPTED: 'Responder on the way',
  ESCALATED: 'Escalated',
  RESOLVED: 'Resolved',
  CANCELLED: 'Cancelled',
};

export function StatusPill({ status }: { status: IncidentStatus | string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
        STYLES[status] ?? STYLES.OPEN
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {LABELS[status] ?? status}
    </span>
  );
}
