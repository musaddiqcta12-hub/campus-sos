import { useCountdown } from '../lib/useCountdown';

export function Countdown({
  deadline,
  compact = false,
}: {
  deadline?: string | null;
  compact?: boolean;
}) {
  const remaining = useCountdown(deadline);
  const total = 20;
  const pct = Math.max(0, Math.min(100, (remaining / total) * 100));

  if (compact) {
    return (
      <span className={`font-mono text-sm font-bold ${remaining <= 5 ? 'text-sos' : 'text-cream'}`}>
        {remaining}s
      </span>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <div
        className={`grid h-16 w-16 shrink-0 place-items-center rounded-full border-4 ${
          remaining <= 5 ? 'border-sos text-sos' : 'border-amber-400/70 text-amber-300'
        }`}
      >
        <span className="font-mono text-xl font-black">{remaining}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">Seconds to accept</p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-raised">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              remaining <= 5 ? 'bg-sos' : 'bg-amber-400'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
