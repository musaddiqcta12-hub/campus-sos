import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { adminApi, demoApi, getAuth, zoneApi } from '../lib/api';
import { connectSocket } from '../lib/socket';
import { LiveMap, type MapMarker } from '../components/LiveMap';
import { FloorPlan } from '../components/FloorPlan';
import { StatusPill } from '../components/StatusPill';
import type { AdminIncident, AdminOverview, AdminVolunteer, Zone } from '../types';

export function AdminDashboardPage() {
  const { t } = useI18n();
  const auth = getAuth();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [volunteers, setVolunteers] = useState<AdminVolunteer[]>([]);
  const [kits, setKits] = useState<any[]>([]);
  const [sms, setSms] = useState<any[]>([]);
  const [abuse, setAbuse] = useState<any[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<'live' | 'volunteers' | 'kits' | 'analytics' | 'ops'>('live');
  const [simZone, setSimZone] = useState('ENG-F2-Z3');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function load() {
    try {
      const [nextOverview, nextVolunteers, nextKits, nextZones, nextSms, nextAbuse] =
        await Promise.all([
          adminApi.overview(),
          adminApi.volunteers(),
          adminApi.kits(),
          zoneApi.list(),
          adminApi.sms(),
          adminApi.abuse(),
        ]);
      setOverview(nextOverview);
      setVolunteers(nextVolunteers);
      setKits(nextKits);
      setZones(nextZones);
      setSms(nextSms);
      setAbuse(nextAbuse);
      setSelectedId((current) => {
        if (current && nextOverview.activeIncidents.some((incident) => incident.id === current)) {
          return current;
        }
        return nextOverview.activeIncidents[0]?.id ?? null;
      });
      setError('');
    } catch (err: any) {
      setError(err.message ?? t('error'));
    } finally {
      setLoading(false);
    }
  }

  function scheduleLoad(delay = 700) {
    if (reloadTimer.current) clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(() => load(), delay);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!auth?.token) return;
    const socket = connectSocket(auth.token);
    socket.emit('admin:subscribe', () => undefined);
    socket.on('incident:new', (payload: any) => {
      if (payload?.incident?.id) setSelectedId(payload.incident.id);
      scheduleLoad(250);
    });
    socket.on('incident:update', () => scheduleLoad());
    socket.on('admin:incident', () => scheduleLoad());
    socket.on('admin:presence', () => scheduleLoad(1200));
    socket.on('kit:update', () => scheduleLoad(300));
    return () => {
      socket.disconnect();
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.token]);

  const selected: AdminIncident | null =
    overview?.activeIncidents.find((incident) => incident.id === selectedId) ?? null;

  const markers: MapMarker[] = useMemo(() => {
    const incidentMarkers: MapMarker[] = (overview?.activeIncidents ?? []).map((incident) => ({
      id: `incident-${incident.id}`,
      lat: incident.lat,
      lng: incident.lng,
      label: incident.publicId,
      sublabel: `${incident.type} · ${incident.zone.name}`,
      color: incident.status === 'ACCEPTED' ? 'amber' : 'red',
    }));
    const volunteerMarkers: MapMarker[] = volunteers
      .filter((v) => v.lastLat != null && v.lastLng != null)
      .map((v) => ({
        id: `volunteer-${v.id}`,
        lat: v.lastLat as number,
        lng: v.lastLng as number,
        label: v.name.split(' ')[0],
        sublabel: `${v.training} · ${v.isAvailable ? 'available' : 'off duty'}`,
        color: v.isAvailable ? ('green' as const) : ('blue' as const),
      }));
    return [...incidentMarkers, ...volunteerMarkers];
  }, [overview, volunteers]);

  const analytics = overview?.analytics;
  const maxDaily = Math.max(1, ...(analytics?.daily.map((d) => d.count) ?? [1]));

  async function run(action: string, fn: () => Promise<unknown>, successMessage: string) {
    setBusy(action);
    setError('');
    setMessage('');
    try {
      await fn();
      await load();
      setMessage(successMessage);
      setTimeout(() => setMessage(''), 3200);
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

  return (
    <div className="py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-sos">{t('adminDashboard')}</p>
          <h1 className="mt-2 text-3xl font-black">{t('adminTitle')}</h1>
          <p className="mt-1 text-sm text-muted">{t('adminSub')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => load()}
            className="rounded-lg border border-line bg-raised px-3 py-2 text-xs font-semibold text-muted hover:text-cream"
          >
            ↻ {t('refreshData')}
          </button>
          <Link
            to="/admin/qr"
            className="rounded-lg bg-sos px-3.5 py-2 text-xs font-bold text-white hover:bg-red-600"
          >
            {t('qrPosters')}
          </Link>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-sos/40 bg-sos/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}
      {message && (
        <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {message}
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={t('liveIncidents')}
          value={String(overview?.activeIncidents.length ?? 0)}
          tone={overview?.activeIncidents.length ? 'red' : 'green'}
          hint={overview?.activeIncidents.length ? 'Needs attention' : t('allClear')}
        />
        <StatCard
          label={t('availableVolunteers')}
          value={`${overview?.volunteers.available ?? 0}/${overview?.volunteers.total ?? 0}`}
          tone="green"
          hint="On duty now"
        />
        <StatCard
          label={t('avgResponse')}
          value={analytics?.avgResponseSeconds ? `${analytics.avgResponseSeconds}s` : '—'}
          tone="amber"
          hint={
            analytics?.avgResponseSeconds
              ? `${analytics.improvementPct}% ${t('improvement')}`
              : 'Waiting for data'
          }
        />
        <StatCard
          label={t('kitsOk')}
          value={`${overview?.kits.ok ?? 0}/${overview?.kits.total ?? 0}`}
          tone="green"
          hint={`${overview?.kits.low ?? 0} low · ${overview?.kits.missing ?? 0} missing`}
        />
      </div>

      <div className="mt-5 flex gap-1 overflow-x-auto rounded-xl border border-line bg-panel p-1">
        {[
          { id: 'live' as const, label: 'Live incidents', badge: overview?.activeIncidents.length ?? 0 },
          { id: 'volunteers' as const, label: 'Volunteers', badge: `${overview?.volunteers.available ?? 0}/${overview?.volunteers.total ?? 0}` },
          { id: 'kits' as const, label: 'First-aid kits', badge: `${overview?.kits.ok ?? 0}/${overview?.kits.total ?? 0}` },
          { id: 'analytics' as const, label: 'Analytics', badge: `${analytics?.avgResponseSeconds ?? 0}s` },
          { id: 'ops' as const, label: 'SMS & abuse', badge: sms.length },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition ${
              tab === item.id
                ? 'bg-sos text-white'
                : 'text-muted hover:bg-raised hover:text-cream'
            }`}
          >
            {item.label}
            <span
              className={`rounded-full px-1.5 py-0.5 text-[9px] ${
                tab === item.id ? 'bg-white/20 text-white' : 'bg-ink text-muted'
              }`}
            >
              {item.badge}
            </span>
          </button>
        ))}
      </div>

      <div className={`mt-5 grid gap-5 ${tab === 'live' ? 'lg:grid-cols-3' : 'lg:grid-cols-1'}`}>
        {tab === 'live' && (
          <div className="space-y-5 lg:col-span-2">
          <section className="rounded-2xl border border-line bg-panel p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-wider text-muted">
                {t('liveIncidents')}
              </h2>
              <span className="flex items-center gap-2 text-[10px] text-muted">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> live
              </span>
            </div>

            {overview?.activeIncidents.length === 0 ? (
              <div className="mt-4 flex items-center gap-4 rounded-xl border border-dashed border-line bg-ink p-5">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-emerald-500/10 text-xl">
                  ✓
                </span>
                <div>
                  <p className="text-sm font-bold">{t('noIncidents')}</p>
                  <p className="text-xs text-muted">Use the simulator to fire a test alert.</p>
                </div>
              </div>
            ) : (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {(overview?.activeIncidents ?? []).map((incident) => (
                  <button
                    key={incident.id}
                    type="button"
                    onClick={() => setSelectedId(incident.id)}
                    className={`rounded-xl border p-4 text-left transition ${
                      selectedId === incident.id
                        ? 'border-sos bg-sos/10'
                        : 'border-line bg-ink hover:border-zinc-500'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-muted">
                        {incident.publicId}
                      </span>
                      <StatusPill status={incident.status} />
                    </div>
                    <p className="mt-2 text-sm font-black">
                      {t(incident.type.toLowerCase())} · {incident.zone.building}
                    </p>
                    <p className="text-xs text-muted">{incident.zone.name}</p>
                    <p className="mt-2 text-[10px] text-muted">
                      {incident.helpersAlerted} alerted · {incident.helpersAccepted} accepted
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-panel p-3">
            <LiveMap markers={markers} height={340} zoom={16} />
            <div className="flex flex-wrap items-center gap-4 px-2 pb-1 pt-3 text-[10px] text-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sos" /> Incident
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Available
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-blue-500" /> Off duty
              </span>
              <span className="ml-auto">Esri Dark Gray canvas · no API key</span>
            </div>
          </section>

          {selected ? (
            <section className="rounded-2xl border border-line bg-panel p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                    {t('selectedIncident')} · {selected.publicId}
                  </p>
                  <h2 className="mt-1 text-xl font-black">
                    {t(selected.type.toLowerCase())} · {selected.zone.building}
                  </h2>
                  <p className="text-sm text-muted">
                    {selected.zone.name} · Floor {selected.zone.floor}
                  </p>
                  {selected.note && (
                    <p className="mt-2 rounded-lg border border-line bg-ink px-3 py-2 text-xs text-muted">
                      “{selected.note}”
                    </p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <StatusPill status={selected.status} />
                  <span className="text-[10px] text-muted">
                    {new Date(selected.createdAt).toLocaleTimeString()}
                  </span>
                </div>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                    {t('assignments')}
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {selected.assignments.map((assignment) => (
                      <div
                        key={assignment.id}
                        className="flex items-center justify-between rounded-lg border border-line bg-ink px-3 py-2"
                      >
                        <div>
                          <p className="text-xs font-bold">
                            {assignment.name} <span className="text-muted">· W{assignment.wave}</span>
                          </p>
                          <p className="text-[10px] text-muted">
                            {assignment.training} · {assignment.distanceMeters} m ·{' '}
                            {assignment.etaSeconds}s
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                            assignment.status === 'ACCEPTED'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : assignment.status === 'ALERTED'
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {assignment.status}
                        </span>
                      </div>
                    ))}
                    {selected.assignments.length === 0 && (
                      <p className="text-xs text-muted">No volunteers alerted yet.</p>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        run('resolve', () => adminApi.resolve(selected.id, 'RESOLVED'), 'Incident resolved.')
                      }
                      disabled={busy !== ''}
                      className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {t('resolve')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        run('false', () => adminApi.resolve(selected.id, 'FALSE_ALARM'), 'Marked false alarm.')
                      }
                      disabled={busy !== ''}
                      className="rounded-lg border border-line bg-raised px-3 py-2 text-xs font-bold text-muted hover:text-cream disabled:opacity-50"
                    >
                      {t('falseAlarm')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        run('escalate', () => adminApi.escalate(selected.id), 'Security & ambulance notified.')
                      }
                      disabled={busy !== '' || selected.status !== 'ALERTING'}
                      className="rounded-lg border border-sos/40 bg-sos/10 px-3 py-2 text-xs font-bold text-red-300 hover:bg-sos/20 disabled:opacity-50"
                    >
                      {t('escalate')}
                    </button>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                    {t('openFloorPlan')}
                  </p>
                  <FloorPlan
                    zones={zones
                      .filter((zone) => zone.building.id === selected.buildingId)
                      .map((zone) => ({
                        code: zone.code,
                        name: zone.name,
                        mapX: zone.mapX,
                        mapY: zone.mapY,
                        floor: zone.floor,
                      }))}
                    highlightCode={selected.zone.code}
                    floor={selected.floor}
                    buildingName={selected.zone.building}
                  />
                  <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-lg border border-line bg-ink p-2">
                      <div className="text-sm font-black text-cream">
                        {selected.responseSeconds != null ? `${selected.responseSeconds}s` : '—'}
                      </div>
                      <div className="text-[9px] uppercase tracking-wider text-muted">Response</div>
                    </div>
                    <div className="rounded-lg border border-line bg-ink p-2">
                      <div className="text-sm font-black text-cream">
                        {selected.kit ? `${selected.kit.distanceMeters} m` : '—'}
                      </div>
                      <div className="text-[9px] uppercase tracking-wider text-muted">Kit</div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <section className="rounded-2xl border border-dashed border-line bg-panel p-8 text-center text-sm text-muted">
              Select an incident to see assignments, indoor floor plan and actions.
            </section>
          )}
        </div>
        )}

        <div className="space-y-5">
          <section
            className={`rounded-2xl border border-line bg-panel p-5 ${
              tab !== 'live' && tab !== 'ops' ? 'hidden' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-wider text-muted">
                {t('simulator')}
              </h2>
              <span className="rounded-full bg-sos/15 px-2 py-0.5 text-[9px] font-bold text-red-300">
                DEMO
              </span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">{t('demoHint')}</p>

            <select
              value={simZone}
              onChange={(event) => setSimZone(event.target.value)}
              className="input mt-3 py-2 text-xs"
            >
              {zones.map((zone) => (
                <option key={zone.code} value={zone.code}>
                  {zone.code} · {zone.name}
                </option>
              ))}
            </select>

            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  run('fire', () => demoApi.fire({ zoneCode: simZone, type: 'MEDICAL' }), 'Test emergency fired.')
                }
                disabled={busy !== ''}
                className="rounded-xl bg-sos px-3 py-2.5 text-xs font-black text-white hover:bg-red-600 disabled:opacity-50"
              >
                🚨 {t('fireEmergency')}
              </button>
              <button
                type="button"
                onClick={() =>
                  run(
                    'auto',
                    () => demoApi.fire({ zoneCode: simZone, type: 'MEDICAL', autoAcceptAfterMs: 3500 }),
                    'Auto-accept demo started.'
                  )
                }
                disabled={busy !== ''}
                className="rounded-xl border border-line bg-raised px-3 py-2.5 text-xs font-bold text-cream hover:border-zinc-500 disabled:opacity-50"
              >
                ⚡ {t('autoAcceptDemo')}
              </button>
              <button
                type="button"
                onClick={() => run('move', () => demoApi.move(), 'Volunteers moved.')}
                disabled={busy !== ''}
                className="rounded-xl border border-line bg-ink px-3 py-2.5 text-xs font-bold text-muted hover:text-cream disabled:opacity-50"
              >
                ↝ {t('moveVolunteers')}
              </button>
              <button
                type="button"
                onClick={() => run('reset', () => demoApi.reset(), 'Demo reset.')}
                disabled={busy !== ''}
                className="rounded-xl border border-line bg-ink px-3 py-2.5 text-xs font-bold text-muted hover:text-cream disabled:opacity-50"
              >
                ⟲ {t('resetDemo')}
              </button>
            </div>

            <div className="mt-2">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                {t('openDemoTabs')}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {['volunteer1', 'volunteer2', 'volunteer3'].map((name, index) => (
                  <a
                    key={name}
                    href={`/volunteer/login?as=${name}@campus.edu`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-center text-xs font-bold text-emerald-300 hover:bg-emerald-500/15"
                  >
                    V{index + 1} ↗
                  </a>
                ))}
              </div>
            </div>
          </section>

          <section
            className={`rounded-2xl border border-line bg-panel p-5 ${
              tab !== 'analytics' && tab !== 'live' ? 'hidden' : ''
            }`}
          >
            <h2 className="text-sm font-black uppercase tracking-wider text-muted">{t('analytics')}</h2>
            <div className="mt-4 flex items-end justify-between">
              <div>
                <div className="text-4xl font-black text-cream">
                  {analytics?.avgResponseSeconds ? `${analytics.avgResponseSeconds}s` : '—'}
                </div>
                <div className="mt-1 text-[10px] uppercase tracking-wider text-muted">
                  {t('avgResponse')}
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-black text-emerald-400">
                  {analytics?.improvementPct ? `${analytics.improvementPct}%` : '—'}
                </div>
                <div className="text-[9px] uppercase tracking-wider text-muted">
                  {t('improvement')}
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-line bg-ink p-3">
              <div className="flex justify-between text-[10px] text-muted">
                <span>0s</span>
                <span>{t('baselineLabel')}: {analytics?.baselineSeconds ?? 540}s</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-raised">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{
                    width: `${Math.max(3, 100 - Math.min(100, ((analytics?.avgResponseSeconds ?? 0) / (analytics?.baselineSeconds ?? 540)) * 100))}%`,
                  }}
                />
              </div>
            </div>

            <div className="mt-4 h-24">
              <div className="flex h-full items-end gap-1.5">
                {(analytics?.daily ?? []).map((day) => (
                  <div key={day.date} className="group flex flex-1 flex-col items-center gap-1">
                    <div
                      className="w-full rounded-t bg-sos/70 transition group-hover:bg-sos"
                      style={{ height: `${Math.max(6, (day.count / maxDaily) * 72)}px` }}
                      title={`${day.date}: ${day.count} incidents`}
                    />
                    <span className="text-[8px] text-zinc-600">{day.date.slice(5)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-line bg-ink p-2.5 text-center">
                <div className="text-sm font-black">{analytics?.p50ResponseSeconds ?? 0}s</div>
                <div className="text-[9px] uppercase tracking-wider text-muted">p50</div>
              </div>
              <div className="rounded-lg border border-line bg-ink p-2.5 text-center">
                <div className="text-sm font-black">{analytics?.p90ResponseSeconds ?? 0}s</div>
                <div className="text-[9px] uppercase tracking-wider text-muted">p90</div>
              </div>
            </div>
            <p className="mt-3 text-[10px] text-muted">
              {analytics?.totalIncidents ?? 0} incidents · {Math.round((analytics?.acceptanceRate ?? 0) * 100)}% accepted
            </p>
            {(analytics?.byType.length ?? 0) > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {analytics?.byType.map((row) => (
                  <span
                    key={row.type}
                    className="rounded-full border border-line bg-ink px-2 py-1 text-[9px] font-semibold text-muted"
                  >
                    {row.type} · {row.count}
                  </span>
                ))}
              </div>
            )}
          </section>

          <section
            className={`rounded-2xl border border-line bg-panel p-5 ${
              tab !== 'volunteers' && tab !== 'live' ? 'hidden' : ''
            }`}
          >
            <h2 className="text-sm font-black uppercase tracking-wider text-muted">{t('volunteers')}</h2>
            <p className="mt-1 text-[11px] text-muted">
              Security can put responders on or off duty here. {overview?.volunteers.available ?? 0} of{' '}
              {overview?.volunteers.total ?? 0} are currently available.
            </p>
            <div
              className={
                tab === 'volunteers'
                  ? 'mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-3'
                  : 'mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-1'
              }
            >
              {volunteers.map((volunteer) => (
                <div
                  key={volunteer.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-line bg-ink px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        volunteer.isAvailable ? 'bg-emerald-500' : 'bg-zinc-600'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{volunteer.name}</p>
                      <p className="text-[9px] uppercase tracking-wider text-muted">
                        {volunteer.training.replace('_', ' ')} · F{volunteer.lastFloor ?? '—'}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {volunteer.activeAssignments > 0 && (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[9px] font-bold text-amber-300">
                        {volunteer.activeAssignments}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        adminApi
                          .updateVolunteer(volunteer.id, { isAvailable: !volunteer.isAvailable })
                          .then(() => load())
                      }
                      className={`rounded-md px-2 py-1 text-[9px] font-bold ${
                        volunteer.isAvailable
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {volunteer.isAvailable ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section
            className={`rounded-2xl border border-line bg-panel p-5 ${
              tab !== 'kits' ? 'hidden' : ''
            }`}
          >
            <h2 className="text-sm font-black uppercase tracking-wider text-muted">{t('kits')}</h2>
            <p className="mt-1 text-[11px] text-muted">
              Update a kit status when security checks it. LOW or MISSING kits are skipped by the route matcher.
            </p>
            <div
              className={
                tab === 'kits'
                  ? 'mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-3'
                  : 'mt-3 space-y-1.5'
              }
            >
              {kits.map((kit) => (
                <div
                  key={kit.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-line bg-ink px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">{kit.code}</p>
                    <p className="truncate text-[9px] text-muted">{kit.label}</p>
                  </div>
                  <select
                    value={kit.status}
                    onChange={(event) =>
                      adminApi.updateKit(kit.id, { status: event.target.value }).then(() => load())
                    }
                    className={`rounded-md border px-2 py-1 text-[10px] font-bold ${
                      kit.status === 'OK'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : kit.status === 'LOW'
                          ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                          : 'border-sos/30 bg-sos/10 text-red-300'
                    }`}
                  >
                    <option value="OK">OK</option>
                    <option value="LOW">LOW</option>
                    <option value="MISSING">MISSING</option>
                  </select>
                </div>
              ))}
            </div>
          </section>

          <section
            className={`rounded-2xl border border-line bg-panel p-5 ${
              tab !== 'ops' ? 'hidden' : ''
            }`}
          >
            <h2 className="text-sm font-black uppercase tracking-wider text-muted">
              Escalation SMS
            </h2>
            <div className="mt-3 space-y-1.5">
              {sms.slice(0, 5).map((row) => (
                <div key={row.id} className="rounded-lg border border-line bg-ink px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-cream">{row.toPhone}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                        row.status === 'SENT'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : row.status === 'FAILED'
                            ? 'bg-sos/15 text-red-300'
                            : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {row.status}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-muted">
                    {row.body}
                  </p>
                  <p className="mt-1 text-[9px] text-zinc-600">
                    {row.provider} · {row.incident?.publicId ?? '—'} ·{' '}
                    {new Date(row.createdAt).toLocaleTimeString()}
                  </p>
                </div>
              ))}
              {sms.length === 0 && (
                <p className="text-[11px] text-muted">No escalation messages yet.</p>
              )}
            </div>

            {abuse.some(
              (row) => row.blockedUntil && new Date(row.blockedUntil).getTime() > Date.now()
            ) && (
              <div className="mt-4 border-t border-line pt-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                  Blocked reporters
                </p>
                <div className="mt-2 space-y-1.5">
                  {abuse
                    .filter(
                      (row) =>
                        row.blockedUntil && new Date(row.blockedUntil).getTime() > Date.now()
                    )
                    .map((row) => (
                      <div
                        key={row.ipHash}
                        className="flex items-center justify-between rounded-lg border border-sos/30 bg-sos/10 px-3 py-2"
                      >
                        <span className="font-mono text-[10px] text-red-200">
                          {row.ipHash.slice(0, 10)}…
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            adminApi.unblockAbuse(row.ipHash).then(() => load())
                          }
                          className="rounded-md bg-raised px-2 py-1 text-[9px] font-bold text-cream"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone: 'red' | 'green' | 'amber';
}) {
  const toneClass =
    tone === 'red'
      ? 'text-sos'
      : tone === 'green'
        ? 'text-emerald-400'
        : 'text-amber-300';
  return (
    <div className="rounded-2xl border border-line bg-panel p-4">
      <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">{label}</p>
      <p className={`mt-2 text-2xl font-black ${toneClass}`}>{value}</p>
      <p className="mt-1 truncate text-[9px] text-muted">{hint}</p>
    </div>
  );
}
