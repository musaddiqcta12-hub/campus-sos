import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { getAuth, volunteerApi } from '../lib/api';
import { connectSocket } from '../lib/socket';
import { useCountdown } from '../lib/useCountdown';
import { Countdown } from '../components/Countdown';
import { LiveMap, type MapMarker } from '../components/LiveMap';
import type { AssignmentDetail, AssignmentRoute } from '../types';

export function VolunteerAlertPage() {
  const { id = '' } = useParams();
  const { t } = useI18n();
  const navigate = useNavigate();
  const auth = getAuth();
  const [detail, setDetail] = useState<AssignmentDetail | null>(null);
  const [route, setRoute] = useState<AssignmentRoute | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [outcome, setOutcome] = useState<'declined' | 'resolved' | 'cancelled' | 'expired' | ''>('');

  const remaining = useCountdown(detail?.alert.expiresAt ?? null);

  async function load() {
    try {
      const data = await volunteerApi.assignment(id);
      setDetail(data);
      setRoute(data.route);
      if (data.assignment.status === 'CANCELLED') setOutcome('cancelled');
      if (data.assignment.status === 'TIMEOUT') setOutcome('expired');
    } catch (err: any) {
      setError(err.message ?? t('error'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!auth?.token) return;
    const socket = connectSocket(auth.token);
    socket.on('alert:cancelled', (payload: any) => {
      if (payload?.assignmentId === id) setOutcome('cancelled');
    });
    socket.on('incident:update', (payload: any) => {
      if (detail && payload?.incident?.publicId === detail.alert.incident.publicId) {
        if (payload.incident.status === 'RESOLVED') setOutcome('resolved');
        if (payload.incident.status === 'CANCELLED') setOutcome('cancelled');
      }
    });
    return () => {
      socket.disconnect();
    };
  }, [auth?.token, id, detail?.alert.incident.publicId]);

  async function accept() {
    setBusy('accept');
    setError('');
    try {
      const result = await volunteerApi.accept(id);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              assignment: { ...prev.assignment, status: 'ACCEPTED' },
              incident: result.incident,
              route: result.route,
            }
          : prev
      );
      setRoute(result.route);
    } catch (err: any) {
      setError(err.message ?? t('error'));
    } finally {
      setBusy('');
    }
  }

  async function decline() {
    setBusy('decline');
    try {
      const result = await volunteerApi.decline(id);
      setOutcome('declined');
      if (result.escalated) setOutcome('expired');
    } catch (err: any) {
      setError(err.message ?? t('error'));
    } finally {
      setBusy('');
    }
  }

  async function resolve() {
    setBusy('resolve');
    try {
      await volunteerApi.resolve(id);
      setOutcome('resolved');
    } catch (err: any) {
      setError(err.message ?? t('error'));
    } finally {
      setBusy('');
    }
  }

  if (loading) {
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-line border-t-sos" />
      </div>
    );
  }

  if (error && !detail) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <h1 className="text-2xl font-black">{t('error')}</h1>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <Link to="/volunteer" className="mt-6 inline-block rounded-xl bg-sos px-5 py-3 text-sm font-bold text-white">
          {t('goHome')}
        </Link>
      </div>
    );
  }

  if (!detail) return null;

  const incident = detail.incident;
  const accepted = detail.assignment.status === 'ACCEPTED';

  if (outcome) {
    const copy = {
      resolved: { title: t('alertResolved'), tone: 'emerald', icon: '✓' },
      declined: { title: t('declinedTitle'), tone: 'zinc', icon: '–' },
      cancelled: { title: t('cancelledByOther'), tone: 'zinc', icon: '–' },
      expired: { title: t('alertExpired'), tone: 'zinc', icon: '!' },
    }[outcome];

    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div
          className={`mx-auto grid h-16 w-16 place-items-center rounded-2xl text-2xl ${
            copy.tone === 'emerald' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-raised text-muted'
          }`}
        >
          {copy.icon}
        </div>
        <h1 className="mt-5 text-2xl font-black">{copy.title}</h1>
        <p className="mt-2 text-sm text-muted">{incident.zone.building} · {incident.zone.name}</p>
        <button
          type="button"
          onClick={() => navigate('/volunteer')}
          className="mt-6 rounded-xl bg-sos px-5 py-3 text-sm font-bold text-white"
        >
          {t('goHome')}
        </button>
      </div>
    );
  }

  if (accepted) {
    const user = getAuth()?.user;
    // Build markers from the authoritative route payload.
    const mapMarkers: MapMarker[] = [];
    if (route) {
      mapMarkers.push({
        id: 'victim',
        lat: route.victim.lat,
        lng: route.victim.lng,
        label: 'Victim',
        sublabel: route.victim.zone.name,
        color: 'red',
      });
      if (route.kit) {
        mapMarkers.push({
          id: 'kit',
          lat: route.kit.lat,
          lng: route.kit.lng,
          label: `Kit ${route.kit.code}`,
          sublabel: route.kit.label,
          color: 'amber',
        });
      }
      if (user?.lastLat != null && user?.lastLng != null) {
        mapMarkers.push({
          id: 'you',
          lat: user.lastLat,
          lng: user.lastLng,
          label: 'You',
          color: 'green',
        });
      }
    }

    const path: [number, number][] = [];
    if (user?.lastLat != null && user?.lastLng != null) path.push([user.lastLat, user.lastLng]);
    if (route?.kit) path.push([route.kit.lat, route.kit.lng]);
    if (route) path.push([route.victim.lat, route.victim.lng]);

    return (
      <div className="mx-auto max-w-3xl py-8 sm:py-12">
        <div className="rounded-3xl border border-emerald-500/30 bg-panel shadow-card">
          <div className="border-b border-line p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.22em] text-emerald-400">
                  {t('acceptedTitle')}
                </p>
                <h1 className="mt-2 text-2xl font-black">
                  {t(incident.type.toLowerCase())} · {incident.zone.building}
                </h1>
                <p className="mt-1 text-sm text-muted">
                  {incident.zone.name} · Floor {incident.zone.floor}
                </p>
              </div>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                En route
              </span>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-line bg-ink p-3 text-center">
                <div className="text-xl font-black text-cream">{route?.kit?.distanceMeters ?? '—'} m</div>
                <div className="text-[9px] uppercase tracking-wider text-muted">To kit</div>
              </div>
              <div className="rounded-xl border border-line bg-ink p-3 text-center">
                <div className="text-xl font-black text-cream">{route?.totalDistanceMeters ?? '—'} m</div>
                <div className="text-[9px] uppercase tracking-wider text-muted">Total</div>
              </div>
              <div className="rounded-xl border border-line bg-ink p-3 text-center">
                <div className="text-xl font-black text-emerald-300">{route?.totalEtaSeconds ?? '—'} s</div>
                <div className="text-[9px] uppercase tracking-wider text-muted">{t('totalEta')}</div>
              </div>
            </div>

            {incident.note && (
              <p className="mt-3 rounded-xl border border-line bg-ink p-3 text-xs text-muted">
                Reporter note: “{incident.note}”
              </p>
            )}
          </div>

          {route && (
            <div className="p-5">
              <LiveMap
                markers={mapMarkers}
                center={[route.victim.lat, route.victim.lng]}
                path={path}
                height={300}
              />

              <div className="mt-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                  {t('routeTitle')}
                </p>
                <ol className="mt-3 space-y-2">
                  {route.steps.map((step, index) => (
                    <li
                      key={`${step}-${index}`}
                      className="flex items-start gap-3 rounded-xl border border-line bg-ink px-4 py-3"
                    >
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sos/15 font-mono text-[10px] font-bold text-sos">
                        {index + 1}
                      </span>
                      <span className="text-sm text-cream">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {route.kit && (
                <div className="mt-4 flex items-center justify-between rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3">
                  <span className="text-sm font-bold text-amber-200">🧰 {route.kit.label}</span>
                  <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-black text-amber-200">
                    {t('kitDistance')} · {route.kit.distanceMeters} m
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="border-t border-line p-6">
            <div className="flex flex-col gap-2 sm:flex-row">
              <a
                href="tel:+919000000001"
                className="flex-1 rounded-xl border border-line bg-raised px-4 py-3 text-center text-sm font-bold text-cream"
              >
                📞 Security
              </a>
              <button
                type="button"
                onClick={resolve}
                disabled={busy === 'resolve'}
                className="flex-1 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-black text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                {busy === 'resolve' ? '…' : t('markResolved')}
              </button>
            </div>
            {error && <p className="mt-3 text-xs text-red-300">{error}</p>}
          </div>
        </div>
      </div>
    );
  }

  const expired = remaining <= 0;
  return (
    <div className="mx-auto max-w-2xl py-8 sm:py-12">
      <div className="overflow-hidden rounded-3xl border border-sos/40 bg-panel shadow-glow">
        <div className="border-b border-line bg-gradient-to-br from-sos/20 to-transparent p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.24em] text-red-300">
                {t('alertTitle')} · wave {detail.assignment.wave}
              </p>
              <h1 className="mt-2 text-3xl font-black">{t(incident.type.toLowerCase())}</h1>
              <p className="mt-1 text-sm text-muted">{t('alertSub')}</p>
            </div>
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-sos/20 text-2xl text-sos">
              !
            </span>
          </div>

          <div className="mt-5 rounded-xl border border-line bg-ink p-4">
            <p className="text-sm font-bold">
              {incident.zone.building} · Floor {incident.zone.floor}
            </p>
            <p className="text-xs text-muted">{incident.zone.name}</p>
            <div className="mt-3 flex gap-4 text-xs">
              <span className="font-bold text-cream">
                {detail.alert.incident.distanceMeters} m {t('distanceAway')}
              </span>
              <span className="text-muted">
                {t('eta')} {detail.alert.incident.etaSeconds}s
              </span>
            </div>
          </div>

          {incident.note && (
            <p className="mt-3 rounded-xl border border-line bg-ink p-3 text-xs text-muted">
              “{incident.note}”
            </p>
          )}

          <div className="mt-5">
            {expired ? (
              <div className="rounded-xl border border-line bg-ink p-4 text-sm text-muted">
                {t('alertExpired')}
              </div>
            ) : (
              <Countdown deadline={detail.alert.expiresAt} />
            )}
          </div>
        </div>

        <div className="p-6">
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={accept}
              disabled={busy !== '' || expired}
              className="flex-[2] rounded-2xl bg-sos px-6 py-5 text-lg font-black text-white shadow-glow transition hover:bg-red-600 disabled:opacity-50"
            >
              {busy === 'accept' ? t('accepting') : `✓ ${t('accept')}`}
            </button>
            <button
              type="button"
              onClick={decline}
              disabled={busy !== ''}
              className="flex-1 rounded-2xl border border-line bg-raised px-6 py-5 text-sm font-bold text-muted hover:text-cream disabled:opacity-50"
            >
              {busy === 'decline' ? t('declining') : t('decline')}
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-sos/40 bg-sos/10 px-4 py-3 text-sm text-red-200">
              {error}
            </div>
          )}

          <div className="mt-4 flex items-center justify-between text-xs text-muted">
            <span>Assignment {detail.assignment.id.slice(0, 8)}</span>
            <Link to="/volunteer" className="hover:text-cream">
              {t('goHome')} →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
