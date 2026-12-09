import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { reporterApi } from '../lib/api';
import { addRecentIncident, findRecentIncident } from '../lib/recent';
import { connectSocket, subscribeToIncident } from '../lib/socket';
import { Countdown } from '../components/Countdown';
import { StatusPill } from '../components/StatusPill';
import type { PublicIncident } from '../types';

const TYPE_ICON: Record<string, string> = {
  MEDICAL: '✚',
  FIRE: '🔥',
  ACCIDENT: '⚠',
  HARASSMENT: '⬤',
};

export function StatusPage() {
  const { publicId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const { t } = useI18n();
  const token =
    searchParams.get('t') ??
    sessionStorage.getItem(`sos-token-${publicId}`) ??
    findRecentIncident(publicId)?.token ??
    '';

  const [incident, setIncident] = useState<PublicIncident | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (searchParams.get('t')) {
      sessionStorage.setItem(`sos-token-${publicId}`, token);
      // Keep the capability token out of the visible URL, history and screenshots.
      window.history.replaceState({}, '', `/s/${publicId}`);
    }
  }, [publicId, searchParams, token]);

  const load = useCallback(async () => {
    if (!publicId || !token) {
      setError(t('incidentNotFoundBody'));
      setLoading(false);
      return;
    }
    try {
      const data = await reporterApi.get(publicId, token);
      setIncident(data);
      const existing = findRecentIncident(data.publicId);
      if (!existing || existing.token !== token) {
        addRecentIncident({
          publicId: data.publicId,
          token,
          type: data.type,
          zone: data.zone.name,
          building: data.zone.building,
          createdAt: data.createdAt,
        });
      }
      setError('');
    } catch (err: any) {
      setError(err.message ?? t('error'));
    } finally {
      setLoading(false);
    }
  }, [publicId, token, t]);

  useEffect(() => {
    load();
    const interval = setInterval(load, 3000);
    return () => clearInterval(interval);
  }, [load]);

  useEffect(() => {
    if (!publicId || !token) return;
    const socket = connectSocket();
    subscribeToIncident(socket, publicId, token, (next) => setIncident(next));
    return () => {
      socket.disconnect();
    };
  }, [publicId, token]);

  async function cancelAlert() {
    if (!incident) return;
    if (!window.confirm(t('cancelConfirm'))) return;
    setCancelling(true);
    try {
      const result = await reporterApi.cancel(incident.publicId, token);
      setIncident(result.incident);
    } catch (err: any) {
      setError(err.message ?? t('error'));
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-line border-t-sos" />
      </div>
    );
  }

  if (error || !incident) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <h1 className="text-2xl font-black">{t('incidentNotFound')}</h1>
        <p className="mt-2 text-sm text-muted">{error || t('incidentNotFoundBody')}</p>
        <Link to="/" className="mt-6 inline-block rounded-xl bg-sos px-5 py-3 text-sm font-bold text-white">
          {t('backHome')}
        </Link>
      </div>
    );
  }

  const isLive = ['OPEN', 'ALERTING', 'ACCEPTED', 'ESCALATED'].includes(incident.status);
  const isResolved = incident.status === 'RESOLVED';
  const isCancelled = incident.status === 'CANCELLED';
  const isEscalated = incident.status === 'ESCALATED';
  const accepted = incident.accepted;

  return (
    <div className="mx-auto max-w-3xl py-8 sm:py-12">
      <div className="flex items-center justify-between text-xs">
        <Link to="/" className="font-semibold text-muted hover:text-cream">
          ← {t('backHome')}
        </Link>
        <span className="flex items-center gap-2 font-mono text-[11px] text-muted">
          <span className={`h-1.5 w-1.5 rounded-full ${isLive ? 'animate-pulse bg-emerald-400' : 'bg-zinc-500'}`} />
          {incident.publicId}
        </span>
      </div>

      <div
        className={`mt-4 overflow-hidden rounded-3xl border shadow-card ${
          isCancelled
            ? 'border-line bg-panel'
            : isResolved
              ? 'border-emerald-500/30 bg-emerald-950/20'
              : isEscalated
                ? 'border-sos/50 bg-sos/10'
                : 'border-line bg-panel'
        }`}
      >
        <div className="border-b border-line/80 p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <span
                className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-2xl ${
                  isCancelled ? 'bg-raised text-muted' : 'bg-sos/15 text-sos'
                }`}
              >
                {TYPE_ICON[incident.type] ?? '!'}
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">
                  {t(incident.type.toLowerCase())} · Floor {incident.zone.floor}
                </p>
                <h1 className="mt-1 text-2xl font-black leading-tight">
                  {isResolved
                    ? t('resolvedTitle')
                    : isCancelled
                      ? t('cancelledTitle')
                      : isEscalated
                        ? t('escalatedTitle')
                        : t('statusTitle')}
                </h1>
                <p className="mt-1 text-sm text-muted">
                  {incident.zone.building} · {incident.zone.name}
                </p>
              </div>
            </div>
            <StatusPill status={incident.status} />
          </div>

          {isEscalated && (
            <div className="mt-4 rounded-xl border border-sos/30 bg-sos/10 p-3 text-xs leading-relaxed text-red-200">
              {t('escalatedSub')}
            </div>
          )}

          {incident.status === 'ALERTING' && incident.waveDeadlineAt && (
            <div className="mt-5 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
              <Countdown deadline={incident.waveDeadlineAt} />
              <p className="mt-3 text-xs text-amber-200/80">
                {incident.helpersAlerted} {t('helpersAlerted')} · {t('wave')} {incident.wave}
              </p>
            </div>
          )}

          {accepted && incident.status === 'ACCEPTED' && (
            <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-emerald-500/20 text-lg">
                ✓
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-emerald-200">
                  {accepted.name} · {accepted.training.replace('_', ' ')}
                </p>
                <p className="text-xs text-emerald-200/70">
                  {t('onTheWay')} · {t('eta')} {accepted.etaSeconds}s
                </p>
              </div>
              <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-black text-emerald-200">
                {t('eta')} {accepted.etaSeconds}s
              </span>
            </div>
          )}

          {incident.kit && (
            <div className="mt-3 flex items-center justify-between rounded-xl border border-line bg-ink/60 px-4 py-3 text-sm">
              <span className="flex items-center gap-2 text-muted">
                <span className="text-lg">🧰</span> {t('kitLabel')}
              </span>
              <span className="font-bold text-cream">
                {incident.kit.label} · {incident.kit.distanceMeters} m
              </span>
            </div>
          )}
        </div>

        <div className="grid gap-5 p-6 sm:grid-cols-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
              {t('waitingHelpers')}
            </p>
            <div className="mt-3 flex gap-2">
              {[0, 1, 2].map((index) => (
                <div
                  key={index}
                  className={`flex h-12 flex-1 items-center justify-center rounded-xl border text-sm font-bold ${
                    index < incident.helpersAlerted
                      ? 'border-sos/40 bg-sos/10 text-red-200'
                      : 'border-line bg-ink text-zinc-600'
                  }`}
                >
                  {index < incident.helpersAccepted ? '✓' : index < incident.helpersAlerted ? '…' : '–'}
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">
              {incident.helpersAlerted} {t('helpersAlerted')} · {incident.helpersAccepted} accepted
            </p>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
              {t('reportedAt')}
            </p>
            <p className="mt-3 text-sm font-bold">
              {new Date(incident.createdAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </p>
            {incident.responseSeconds != null && (
              <p className="mt-1 text-xs text-emerald-300">
                {t('responseTime')}: {incident.responseSeconds}s
              </p>
            )}
            {incident.note && (
              <p className="mt-3 rounded-lg border border-line bg-ink p-2.5 text-xs text-muted">
                “{incident.note}”
              </p>
            )}
          </div>
        </div>

        <div className="border-t border-line/80 p-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">{t('timeline')}</p>
          <div className="mt-4 space-y-3">
            {incident.timeline.map((item, index) => (
              <div key={`${item.at}-${index}`} className="flex items-start gap-3">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-sos" />
                <div className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
                  <p className="text-sm text-cream">{item.label}</p>
                  <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                    {new Date(item.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-line/80 bg-ink/40 p-6">
          <p className="text-[11px] leading-relaxed text-muted">{t('keepOpen')}</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <a
              href="tel:+919000000001"
              className="flex-1 rounded-xl bg-sos px-4 py-3 text-center text-sm font-bold text-white hover:bg-red-600"
            >
              📞 {t('callSecurity')}
            </a>
            <a
              href="tel:112"
              className="flex-1 rounded-xl border border-line bg-raised px-4 py-3 text-center text-sm font-bold text-cream hover:border-zinc-500"
            >
              🚑 {t('callAmbulance')}
            </a>
            {['OPEN', 'ALERTING', 'ESCALATED'].includes(incident.status) && (
              <button
                type="button"
                onClick={cancelAlert}
                disabled={cancelling}
                className="rounded-xl border border-line bg-ink px-4 py-3 text-sm font-semibold text-muted hover:text-cream disabled:opacity-50"
              >
                {cancelling ? '…' : t('cancelAlert')}
              </button>
            )}
          </div>
          {error && <p className="mt-3 text-xs text-red-300">{error}</p>}
        </div>
      </div>
    </div>
  );
}
