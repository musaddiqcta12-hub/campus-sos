import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { getAuth, reporterApi, zoneApi } from '../lib/api';
import {
  clearRecentIncidents,
  getRecentIncidents,
  removeRecentIncident,
  type RecentIncident,
} from '../lib/recent';
import { StatusPill } from '../components/StatusPill';
import type { PublicIncident, Zone } from '../types';

function relativeTime(value: string): string {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(value).toLocaleDateString();
}

export function LandingPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const auth = getAuth();

  const [zones, setZones] = useState<Zone[]>([]);
  const [buildingId, setBuildingId] = useState('');
  const [floor, setFloor] = useState(1);
  const [zoneCode, setZoneCode] = useState('');

  const [recent, setRecent] = useState<RecentIncident[]>(() => getRecentIncidents());
  const [recentStatus, setRecentStatus] = useState<Record<string, PublicIncident | null>>({});

  useEffect(() => {
    zoneApi
      .list()
      .then((list) => {
        setZones(list);
        const preferred = list.find((zone) => zone.code === 'ENG-F2-Z3') ?? list[0];
        if (preferred) {
          setBuildingId(preferred.building.id);
          setFloor(preferred.floor);
          setZoneCode(preferred.code);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (recent.length === 0) {
        setRecentStatus({});
        return;
      }
      const entries = await Promise.all(
        recent.map(async (item) => {
          try {
            const incident = await reporterApi.get(item.publicId, item.token);
            return [item.publicId, incident] as const;
          } catch {
            return [item.publicId, null] as const;
          }
        })
      );
      if (!cancelled) setRecentStatus(Object.fromEntries(entries));
    }
    load();
    const timer = setInterval(load, 10_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [recent]);

  const buildings = useMemo(() => {
    const map = new Map<string, { id: string; name: string; code: string; floors: number }>();
    for (const zone of zones) {
      if (!map.has(zone.building.id)) {
        map.set(zone.building.id, {
          id: zone.building.id,
          name: zone.building.name,
          code: zone.building.code,
          floors: zone.building.floors ?? 3,
        });
      }
    }
    return Array.from(map.values());
  }, [zones]);

  const selectedBuilding = buildings.find((building) => building.id === buildingId);
  const floorZones = zones
    .filter((zone) => zone.building.id === buildingId && zone.floor === floor)
    .sort((a, b) => a.code.localeCompare(b.code));

  useEffect(() => {
    if (!selectedBuilding) return;
    if (!floorZones.some((zone) => zone.code === zoneCode)) {
      setZoneCode(floorZones[0]?.code ?? '');
    }
  }, [buildingId, floor, floorZones, selectedBuilding, zoneCode]);

  const demoZones = zones.filter((zone) => zone.code.includes('-F2-')).slice(0, 6);
  const shownDemoZones = demoZones.length >= 3 ? demoZones : zones.slice(0, 6);
  const activeRecent = recent.find((item) => {
    const status = recentStatus[item.publicId]?.status;
    return status ? ['ALERTING', 'ACCEPTED', 'ESCALATED'].includes(status) : false;
  });

  function chooseBuilding(nextId: string) {
    const building = buildings.find((item) => item.id === nextId);
    setBuildingId(nextId);
    const nextFloor = Math.min(Math.max(1, floor), building?.floors ?? 3);
    setFloor(nextFloor);
    const nextZone = zones
      .filter((zone) => zone.building.id === nextId && zone.floor === nextFloor)
      .sort((a, b) => a.code.localeCompare(b.code))[0];
    setZoneCode(nextZone?.code ?? '');
  }

  function chooseFloor(nextFloor: number) {
    setFloor(nextFloor);
    const nextZone = zones
      .filter((zone) => zone.building.id === buildingId && zone.floor === nextFloor)
      .sort((a, b) => a.code.localeCompare(b.code))[0];
    setZoneCode(nextZone?.code ?? '');
  }

  function clearHistory() {
    clearRecentIncidents();
    setRecent([]);
    setRecentStatus({});
  }

  function removeOne(publicId: string) {
    removeRecentIncident(publicId);
    setRecent((current) => current.filter((item) => item.publicId !== publicId));
  }

  return (
    <div>
      <section className="relative overflow-hidden py-12 sm:py-20">
        <div className="absolute -right-40 top-10 -z-10 h-80 w-80 rounded-full bg-sos/10 blur-3xl" />
        <div className="grid items-start gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sos/30 bg-sos/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-red-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sos" />
              Live on campus · 3 buildings · 32 zones
            </div>
            <h1 className="max-w-2xl text-5xl font-black leading-[0.95] tracking-tight sm:text-6xl">
              {t('heroTitle')}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              {t('heroSub')}
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                href="#report"
                className="group inline-flex items-center justify-center gap-3 rounded-2xl bg-sos px-6 py-4 text-base font-black text-white shadow-glow transition hover:bg-red-600"
              >
                <span className="grid h-7 w-7 place-items-center rounded-full bg-white/15 text-sm">!</span>
                {t('needHelp')}
                <span className="transition group-hover:translate-y-0.5">↓</span>
              </a>
              <Link
                to="/volunteer"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-line bg-raised px-6 py-4 text-base font-bold text-cream transition hover:border-zinc-500"
              >
                {t('iAmVolunteer')}
              </Link>
            </div>

            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
              <span>No app install</span>
              <span>No reporter login</span>
              <span>3 nearest volunteers</span>
              <span>20s escalation</span>
            </div>

            <div className="mt-9 grid max-w-lg grid-cols-3 gap-3">
              {[
                { value: '<90s', label: t('statTarget') },
                { value: '20', label: t('statVolunteers') },
                { value: '10', label: t('statKits') },
              ].map((stat) => (
                <div key={stat.label} className="rounded-2xl border border-line bg-panel/80 p-4">
                  <div className="text-2xl font-black text-cream">{stat.value}</div>
                  <div className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap gap-2 text-[11px]">
              <a
                href="tel:+919000000001"
                className="rounded-lg border border-line bg-panel px-3 py-2 font-bold text-cream hover:border-zinc-500"
              >
                📞 Campus security
              </a>
              <a
                href="tel:112"
                className="rounded-lg border border-sos/30 bg-sos/10 px-3 py-2 font-bold text-red-200 hover:bg-sos/15"
              >
                🚑 Emergency · 112
              </a>
            </div>
          </div>

          <div id="report" className="scroll-mt-24 rounded-[2rem] border border-line bg-panel p-5 shadow-card sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-sos">
                  Report an emergency
                </p>
                <h2 className="mt-1 text-2xl font-black">Where are you right now?</h2>
              </div>
              <span className="rounded-full border border-sos/30 bg-sos/10 px-2.5 py-1 text-[10px] font-bold text-red-300">
                NO LOGIN
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Pick the building, floor and zone on your poster. The exact location is attached
              automatically — no address typing.
            </p>

            {activeRecent && (
              <Link
                to={`/s/${activeRecent.publicId}`}
                className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5"
              >
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                    Your active request
                  </p>
                  <p className="text-xs font-bold text-cream">
                    {activeRecent.type} · {activeRecent.zone}
                  </p>
                </div>
                <span className="text-emerald-300">→</span>
              </Link>
            )}

            <div className="mt-5 space-y-3">
              <div>
                <label className="label" htmlFor="portal-building">
                  Building
                </label>
                <select
                  id="portal-building"
                  className="input py-2.5 text-sm"
                  value={buildingId}
                  onChange={(event) => chooseBuilding(event.target.value)}
                >
                  {buildings.map((building) => (
                    <option key={building.id} value={building.id}>
                      {building.name} ({building.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-[110px_1fr] gap-3">
                <div>
                  <label className="label" htmlFor="portal-floor">
                    Floor
                  </label>
                  <select
                    id="portal-floor"
                    className="input py-2.5 text-sm"
                    value={floor}
                    onChange={(event) => chooseFloor(Number(event.target.value))}
                  >
                    {Array.from({ length: selectedBuilding?.floors ?? 3 }, (_, index) => index + 1).map(
                      (value) => (
                        <option key={value} value={value}>
                          {value}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="portal-zone">
                    Zone
                  </label>
                  <select
                    id="portal-zone"
                    className="input py-2.5 text-sm"
                    value={zoneCode}
                    onChange={(event) => setZoneCode(event.target.value)}
                  >
                    {floorZones.map((zone) => (
                      <option key={zone.code} value={zone.code}>
                        {zone.name.replace(/^\d\w\w Floor · /, '')} · {zone.code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => zoneCode && navigate(`/r/${zoneCode}`)}
              disabled={!zoneCode}
              className="mt-5 flex w-full items-center justify-between rounded-2xl bg-sos px-5 py-4 text-left text-base font-black text-white shadow-glow transition hover:bg-red-600 disabled:opacity-50"
            >
              <span>Continue to alert</span>
              <span className="grid h-9 w-9 place-items-center rounded-full bg-white/15">→</span>
            </button>

            <div className="mt-3 flex items-center justify-between text-[10px] text-muted">
              <span>Or scan the QR poster on your floor</span>
              <Link to={activeRecent ? `/s/${activeRecent.publicId}` : '/privacy'} className="font-bold text-red-300 hover:text-white">
                {activeRecent ? 'Track request' : 'Privacy & limits'}
              </Link>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 text-[10px] text-muted">
              <span className="rounded-lg border border-line bg-ink px-2.5 py-2">🏢 Building + floor + zone</span>
              <span className="rounded-lg border border-line bg-ink px-2.5 py-2">⚡ 3 nearest volunteers</span>
              <span className="rounded-lg border border-line bg-ink px-2.5 py-2">🧰 Nearest first-aid kit</span>
              <span className="rounded-lg border border-line bg-ink px-2.5 py-2">🔒 No continuous GPS</span>
            </div>
          </div>
        </div>
      </section>

      {recent.length > 0 && (
        <section className="border-t border-line/70 py-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sos">On this device</p>
              <h2 className="mt-1 text-2xl font-black">Your recent requests</h2>
              <p className="mt-1 text-xs text-muted">
                Tokens stay in this browser only. Clear them whenever you want.
              </p>
            </div>
            <button
              type="button"
              onClick={clearHistory}
              className="rounded-lg border border-line bg-raised px-3 py-2 text-xs font-semibold text-muted hover:text-cream"
            >
              Clear history
            </button>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {recent.map((item) => {
              const incident = recentStatus[item.publicId];
              return (
                <div
                  key={item.publicId}
                  className="rounded-2xl border border-line bg-panel p-4 transition hover:border-zinc-500"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/s/${item.publicId}`} className="min-w-0 flex-1">
                      <p className="font-mono text-[10px] font-bold text-muted">{item.publicId}</p>
                      <p className="mt-1 truncate text-sm font-black">
                        {item.type} · {item.zone}
                      </p>
                      <p className="truncate text-[10px] text-muted">{item.building}</p>
                    </Link>
                    {incident ? <StatusPill status={incident.status} /> : (
                      <span className="rounded-full border border-line px-2 py-1 text-[9px] font-bold text-muted">
                        EXPIRED
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-zinc-500">
                      {relativeTime(item.createdAt)}
                      {incident?.accepted ? ` · ${incident.accepted.name}` : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => removeOne(item.publicId)}
                        className="text-[10px] font-semibold text-muted hover:text-red-300"
                      >
                        Remove
                      </button>
                      <Link
                        to={`/s/${item.publicId}`}
                        className="rounded-lg bg-raised px-2.5 py-1.5 text-[10px] font-bold text-cream hover:border-zinc-500"
                      >
                        Track →
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="border-t border-line/70 py-10">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sos">Demo QR zones</p>
            <h2 className="mt-2 text-2xl font-black">Tap a floor poster</h2>
          </div>
          <span className="text-xs text-muted">Live demo data</span>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {shownDemoZones.map((zone) => (
            <Link
              key={zone.code}
              to={`/r/${zone.code}`}
              className="group rounded-xl border border-line bg-panel p-3 transition hover:border-sos/60 hover:bg-sos-soft/30"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-muted">{zone.code}</span>
                <span className="text-sos transition group-hover:translate-x-0.5">→</span>
              </div>
              <p className="mt-2 truncate text-xs font-semibold text-cream">
                {zone.name.replace(/^\d\w\w Floor · /, '')}
              </p>
              <p className="mt-0.5 text-[10px] text-zinc-500">{zone.building.name}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-t border-line/70 py-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sos">The 90-second loop</p>
            <h2 className="mt-2 text-2xl font-black sm:text-3xl">{t('howItWorks')}</h2>
          </div>
          <Link to="/admin" className="hidden text-sm font-semibold text-muted hover:text-cream sm:block">
            {t('adminDashboard')} →
          </Link>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            { n: '01', title: t('stepScanTitle'), body: t('stepScanBody') },
            { n: '02', title: t('stepAlertTitle'), body: t('stepAlertBody') },
            { n: '03', title: t('stepRespondTitle'), body: t('stepRespondBody') },
          ].map((step) => (
            <div key={step.n} className="rounded-2xl border border-line bg-panel p-6">
              <span className="font-mono text-xs font-bold text-sos">{step.n}</span>
              <h3 className="mt-3 text-lg font-black">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 border-t border-line/70 py-12 md:grid-cols-3">
        <a
          href="#report"
          className="group rounded-2xl border border-line bg-panel p-6 transition hover:border-sos/50"
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">For reporters</p>
          <h3 className="mt-2 text-xl font-black">Send an emergency alert</h3>
          <p className="mt-2 text-sm text-muted">Pick your zone, choose the emergency and track help live.</p>
          <span className="mt-4 inline-block text-sm font-bold text-sos group-hover:translate-x-1">→</span>
        </a>
        <Link
          to="/volunteer"
          className="group rounded-2xl border border-line bg-panel p-6 transition hover:border-sos/50"
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">For responders</p>
          <h3 className="mt-2 text-xl font-black">Volunteer HQ</h3>
          <p className="mt-2 text-sm text-muted">Go on duty, accept the nearest alert and follow the kit route.</p>
          <span className="mt-4 inline-block text-sm font-bold text-sos group-hover:translate-x-1">→</span>
        </Link>
        <Link
          to={auth ? '/admin' : '/admin/login'}
          className="group rounded-2xl border border-line bg-panel p-6 transition hover:border-sos/50"
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">For campus security</p>
          <h3 className="mt-2 text-xl font-black">Security command console</h3>
          <p className="mt-2 text-sm text-muted">Live incidents, responders, kits, SMS escalation and analytics.</p>
          <span className="mt-4 inline-block text-sm font-bold text-sos group-hover:translate-x-1">→</span>
        </Link>
      </section>
    </div>
  );
}
