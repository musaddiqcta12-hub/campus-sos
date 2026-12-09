import { Link } from 'react-router-dom';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="group flex items-center gap-3">
      <span className="relative grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-sos to-sos-dark shadow-glow">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" aria-hidden="true">
          <path
            d="M12 3 20 6.2v5.1c0 4.4-3.1 7.6-8 9.7-4.9-2.1-8-5.3-8-9.7V6.2L12 3Z"
            fill="white"
            opacity=".18"
          />
          <path d="M11 7h2v4h4v2h-4v4h-2v-4H7v-2h4V7Z" fill="white" />
        </svg>
      </span>
      <span className="leading-tight">
        <span className="block text-[17px] font-black tracking-tight text-cream">
          Campus<span className="text-sos">SOS</span>
        </span>
        {!compact && (
          <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
            90-second response
          </span>
        )}
      </span>
    </Link>
  );
}
