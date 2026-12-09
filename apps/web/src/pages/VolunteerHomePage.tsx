import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import {
  authApi,
  getAuth,
  volunteerApi,
  zoneApi,
  type AuthState,
} from '../lib/api';
import { connectSocket } from '../lib/socket';
import { enablePushNotifications } from '../lib/push';
import { Countdown } from '../components/Countdown';
import type { ActiveAssignment, User, VolunteerHistory, Zone } from '../types';

export function VolunteerHomePage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [auth] = useState<AuthState | null>(() => getAuth());
  const [user, setUser] = useState<User | null>(auth?.user ?? null);
  const [assignments, setAssignments] = useState<ActiveAssignment[]>([]);
  const [history, setHistory] = useState<VolunteerHistory | null>(null);
  const [zones, setZones] = useState<Zone[]>([]);
  const [selectedZone, setSelectedZone] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [pushState, setPushState] = useState<'idle' | 'on' | 'error'>('idle');

  const token = auth?.token;
  const groupedZones = useMemo(() => {
    const groups = new Map<string, Zone[]>();
    for (const zone of zones) {
      const key = zone.building.name;
      groups.set(key, [...(groups.get(key) ?? []), zone]);
    }
    return Array.from(groups.entries());
  }, [zones]);

  async function load() {
    try {
      const [me, zoneList, historyData] = await Promise.all([
        volunteerApi.me(),
        zoneApi.list(),
        volunteerApi.history(),
      ]);
      setUser(me.user);
      setAssignments(me.assignments);
      setZones(zoneList);
      setHistory(historyData);
      if (!selectedZone) {
        const current = zoneList.find((z) => z.id === me.user.lastZoneId);
        if (current) setSelectedZone(current.code);
      }
    } catch (err: any) {
      setError(err.message ?? t('error'));
    }
  }

  useEffect(() => {
    load();
    const interval = setInterval(load, 10_000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!token) return;
    const socket = connectSocket(token);
    socket.on('alert:new', (payload: any) => {
      if ('vibrate' in navigator) navigator.vibrate?.([300, 120, 300, 120, 500]);
      if (payload?.assignmentId) navigate(`/volunteer/alert/${payload.assignmentId}`);
    });
    socket.on('alert:cancelled', () => load());
    return () => {
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function toggleAvailability() {
    if (!user) return;
    setBusy(true);
    setError('');
    try {
      const result = await volunteerApi.setStatus({ isAvailable: !user.isAvailable });
      setUser(result.user);
    } catch (err: any) {
      setError(err.message ?? t('error'));
    } finally {
      setBusy(false);
    }
  }

  async function updateLocation() {
    if (!selectedZone) return;
    setBusy(true);
    setError('');
    try {
      const result = await volunteerApi.setStatus({ zoneCode: selectedZone });
      setUser(result.user);
      setMessage(t('locationUpdated'));
      setTimeout(() => setMessage(''), 2500);
    } catch (err: any) {
      setError(err.message ?? t('error'));
    } finally {
      setBusy(false);
    }
  }

  function useGps() {
    if (!navigator.geolocation) {
      setError(t('gpsError'));
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const result = await volunteerApi.setStatus({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
          setUser(result.user);
          setMessage(t('locationUpdated'));
        } catch (err: any) {
          setError(err.message ?? t('error'));
        } finally {
          setBusy(false);
        }
      },
      () => {
        setError(t('gpsError'));
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  async function enablePush() {
    try {
      await enablePushNotifications();
      setPushState('on');
    } catch (err: any) {
      setPushState('error');
      setError(err.message ?? t('error'));
    }
  }

  function logout() {
    authApi.logout();
    navigate('/');
  }

  if (!user) {
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-line border-t-sos" />
      </div>
    );
  }

  const alert = assignments[0];

  return (
    <div className="mx-auto max-w-4xl py-8 sm:py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-sos">Volunteer HQ</p>
          <h1 className="mt-2 text-3xl font-black">{user.name}</h1>
          <p className="mt-1 text-sm text-muted">
            {user.training.replace('_', ' ')} · {user.languages.split(',').join(' / ')} ·{' '}
            {user.role === 'SECURITY' ? 'Campus security' : 'Volunteer'}
          </p>
          <p className="mt-1 text-xs text-muted">Review alerts, grab the nearest kit, reach the victim.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={logout}
            className="rounded-lg border border-line bg-raised px-3 py-2 text-xs font-semibold text-muted hover:text-cream"
          >
            {t('logout')}
          </button>
          <Link
            to="/"
            className="rounded-lg border border-line bg-raised px-3 py-2 text-xs font-semibold text-muted hover:text-cream"
          >
            {t('backHome')}
          </Link>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-line bg-panel p-3 text-center">
          <div className="text-xl font-black text-cream">{history?.stats.accepted ?? 0}</div>
          <div className="text-[9px] uppercase tracking-wider text-muted">Accepted</div>
        </div>
        <div className="rounded-xl border border-line bg-panel p-3 text-center">
          <div className="text-xl font-black text-emerald-400">{history?.stats.resolved ?? 0}</div>
          <div className="text-[9px] uppercase tracking-wider text-muted">Resolved</div>
        </div>
        <div className="rounded-xl border border-line bg-panel p-3 text-center">
          <div className="text-xl font-black text-amber-300">
            {history?.stats.avgResponseSeconds ? `${history.stats.avgResponseSeconds}s` : '—'}
          </div>
          <div className="text-[9px] uppercase tracking-wider text-muted">Avg response</div>
        </div>
      </div>

      {alert && (
        <Link
          to={`/volunteer/alert/${alert.assignmentId}`}
          className="mt-4 block animate-pulseRing rounded-2xl border border-sos/50 bg-sos/15 p-5"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-red-300">
                {t('activeAlerts')} · {alert.status}
              </p>
              <p className="mt-1 text-lg font-black">
                {t(alert.incident.type.toLowerCase())} · {alert.incident.zone.name}
              </p>
              <p className="text-xs text-red-200/70">
                {alert.incident.distanceMeters} m {t('distanceAway')} · {t('eta')} {alert.incident.etaSeconds}s
              </p>
            </div>
            <div className="text-right">
              {alert.status === 'ALERTED' ? (
                <Countdown deadline={alert.expiresAt} compact />
              ) : (
                <span className="rounded-full bg-emerald-500/20 px-2 py-1 text-[10px] font-bold text-emerald-200">
                  On route
                </span>
              )}
              <div className="mt-2 text-2xl text-sos">→</div>
            </div>
          </div>
        </Link>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-line bg-panel p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                {user.isAvailable ? t('onDuty') : t('offDuty')}
              </p>
              <h2 className="mt-2 text-xl font-black">
                {user.isAvailable ? 'Ready to respond' : 'Not receiving alerts'}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                {user.isAvailable ? t('availableHint') : t('unavailableHint')}
              </p>
            </div>
            <button
              type="button"
              onClick={toggleAvailability}
              disabled={busy}
              className={`relative h-8 w-14 shrink-0 rounded-full transition ${
                user.isAvailable ? 'bg-emerald-500' : 'bg-zinc-700'
              }`}
              aria-label="Toggle availability"
            >
              <span
                className={`absolute top-1 h-6 w-6 rounded-full bg-white transition ${
                  user.isAvailable ? 'left-7' : 'left-1'
                }`}
              />
            </button>
          </div>

          <div className="mt-6 border-t border-line pt-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
              {t('yourLocation')}
            </p>
            <p className="mt-1 text-xs text-muted">
              {user.lastLat != null
                ? `${user.lastLat.toFixed(5)}, ${user.lastLng?.toFixed(5)} · Floor ${user.lastFloor ?? '—'}`
                : 'No location yet'}
            </p>

            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
              <select
                className="input py-2.5 text-sm"
                value={selectedZone}
                onChange={(event) => setSelectedZone(event.target.value)}
              >
                <option value="">Select your zone…</option>
                {groupedZones.map(([building, buildingZones]) => (
                  <optgroup key={building} label={building}>
                    {buildingZones.map((zone) => (
                      <option key={zone.code} value={zone.code}>
                        F{zone.floor} · {zone.name.replace(/^\d\w\w Floor · /, '')}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <button
                type="button"
                onClick={updateLocation}
                disabled={busy || !selectedZone}
                className="rounded-xl bg-raised px-4 py-2.5 text-xs font-bold text-cream hover:border-zinc-500 disabled:opacity-50"
              >
                {t('updateLocation')}
              </button>
            </div>
            <button
              type="button"
              onClick={useGps}
              disabled={busy}
              className="mt-2 w-full rounded-xl border border-line bg-ink px-4 py-2.5 text-xs font-bold text-muted hover:text-cream disabled:opacity-50"
            >
              📍 {t('useGps')}
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
            {t('enablePush')}
          </p>
          <h2 className="mt-2 text-xl font-black">Never miss an alert</h2>
          <p className="mt-2 text-xs leading-relaxed text-muted">{t('pushHint')}</p>

          <button
            type="button"
            onClick={enablePush}
            disabled={pushState === 'on'}
            className={`mt-5 w-full rounded-xl px-4 py-3 text-sm font-bold ${
              pushState === 'on'
                ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'bg-sos text-white hover:bg-red-600'
            }`}
          >
            {pushState === 'on' ? `✓ ${t('pushEnabled')}` : t('enablePush')}
          </button>

          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-5 text-center">
            <div className="rounded-xl bg-ink p-3">
              <div className="text-lg font-black text-cream">{assignments.length}</div>
              <div className="text-[9px] uppercase tracking-wider text-muted">Alerts</div>
            </div>
            <div className="rounded-xl bg-ink p-3">
              <div className="text-lg font-black text-cream">{user.lastFloor ?? '—'}</div>
              <div className="text-[9px] uppercase tracking-wider text-muted">Floor</div>
            </div>
            <div className="rounded-xl bg-ink p-3">
              <div className="text-lg font-black text-emerald-400">
                {user.isAvailable ? 'ON' : 'OFF'}
              </div>
              <div className="text-[9px] uppercase tracking-wider text-muted">Duty</div>
            </div>
          </div>
        </section>
      </div>

      {message && (
        <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {message}
        </div>
      )}
      {error && (
        <div className="mt-4 rounded-xl border border-sos/40 bg-sos/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      <section className="mt-4 rounded-2xl border border-line bg-panel p-6">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
            {t('activeAlerts')}
          </p>
          <span className="rounded-full border border-line px-2 py-0.5 text-[10px] text-muted">
            auto-refresh
          </span>
        </div>
        {assignments.length === 0 ? (
          <div className="mt-5 flex items-center gap-4 rounded-xl border border-dashed border-line bg-ink p-5">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-emerald-500/10 text-xl">
              ✓
            </span>
            <div>
              <p className="text-sm font-bold">{t('noAlerts')}</p>
              <p className="text-xs text-muted">{t('standby')}</p>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            {assignments.map((item) => (
              <Link
                key={item.assignmentId}
                to={`/volunteer/alert/${item.assignmentId}`}
                className="flex items-center justify-between rounded-xl border border-sos/30 bg-sos/10 px-4 py-3"
              >
                <div>
                  <p className="text-sm font-bold">
                    {t(item.incident.type.toLowerCase())} · {item.incident.zone.name}
                  </p>
                  <p className="text-xs text-muted">
                    {item.incident.distanceMeters} m · {item.status}
                  </p>
                </div>
                <span className="text-sos">→</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="mt-4 rounded-2xl border border-line bg-panel p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
              My recent responses
            </p>
            <p className="mt-1 text-xs text-muted">Your last 25 alerts, newest first.</p>
          </div>
          <span className="rounded-full border border-line px-2 py-0.5 text-[10px] text-muted">
            {history?.stats.totalAssignments ?? 0} total
          </span>
        </div>

        {history && history.items.length > 0 ? (
          <div className="mt-4 space-y-2">
            {history.items.slice(0, 8).map((item) => {
              const tone =
                item.status === 'ACCEPTED'
                  ? 'border-emerald-500/25 bg-emerald-500/10'
                  : item.status === 'TIMEOUT'
                    ? 'border-amber-500/25 bg-amber-500/10'
                    : 'border-line bg-ink';
              return (
                <div key={item.assignmentId} className={`rounded-xl border px-4 py-3 ${tone}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold">
                        {t(item.incident.type.toLowerCase())} · {item.incident.zone.name}
                      </p>
                      <p className="truncate text-[10px] text-muted">
                        {item.incident.zone.building} · Floor {item.incident.zone.floor} ·{' '}
                        {relativeTime(item.alertedAt)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                        item.status === 'ACCEPTED'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : item.status === 'TIMEOUT'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-muted">
                    <span>{item.distanceMeters} m away</span>
                    <span>{item.incident.status}</span>
                    {item.incident.responseSeconds != null && (
                      <span>Response {item.incident.responseSeconds}s</span>
                    )}
                    {item.status === 'ACCEPTED' &&
                      ['ACCEPTED', 'ALERTING', 'ESCALATED'].includes(item.incident.status) && (
                        <Link
                          to={`/volunteer/alert/${item.assignmentId}`}
                          className="ml-auto font-bold text-sos"
                        >
                          Open route →
                        </Link>
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed border-line bg-ink p-5 text-sm text-muted">
            No responses yet. Your accepted, declined and timed-out alerts will appear here.
          </div>
        )}
      </section>
    </div>
  );
}

function relativeTime(value: string): string {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(value).toLocaleDateString();
}
