import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { getAuth, zoneApi } from '../lib/api';
import type { Zone } from '../types';

export function LandingPage() {
  const { t } = useI18n();
  const auth = getAuth();
  const [zones, setZones] = useState<Zone[]>([]);

  useEffect(() => {
    zoneApi.list().then(setZones).catch(() => undefined);
  }, []);

  const demoZones = zones.filter((z) => z.code.includes('-F2-')).slice(0, 6);
  const fallbackZones = zones.slice(0, 6);
  const shown = demoZones.length >= 3 ? demoZones : fallbackZones;
  const firstZone = zones.find((z) => z.code === 'ENG-F2-Z3') ?? zones[0];

  return (
    <div>
      <section className="relative overflow-hidden py-14 sm:py-20">
        <div className="absolute -right-40 top-10 -z-10 h-80 w-80 rounded-full bg-sos/10 blur-3xl" />
        <div className="grid items-center gap-10 lg:grid-cols-2">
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
              <Link
                to={firstZone ? `/r/${firstZone.code}` : '/r/ENG-F2-Z3'}
                className="group inline-flex items-center justify-center gap-3 rounded-2xl bg-sos px-6 py-4 text-base font-black text-white shadow-glow transition hover:bg-red-600"
              >
                <span className="grid h-7 w-7 place-items-center rounded-full bg-white/15 text-sm">!</span>
                {t('needHelp')}
                <span className="transition group-hover:translate-x-0.5">→</span>
              </Link>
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

            <div className="mt-10 grid max-w-lg grid-cols-3 gap-3">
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
          </div>

          <div className="relative">
            <div className="absolute inset-0 -z-10 rounded-[2rem] bg-gradient-to-br from-sos/20 via-transparent to-transparent blur-2xl" />
            <div className="rounded-[2rem] border border-line bg-panel p-5 shadow-card sm:p-7">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">
                    Building poster
                  </p>
                  <p className="mt-1 text-sm font-bold">Engineering Block · 2nd Floor</p>
                </div>
                <span className="rounded-full bg-sos/15 px-2.5 py-1 text-[10px] font-bold text-red-300">
                  LIVE DEMO
                </span>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {shown.map((zone) => (
                  <Link
                    key={zone.code}
                    to={`/r/${zone.code}`}
                    className="group rounded-xl border border-line bg-ink p-3 transition hover:border-sos/60 hover:bg-sos-soft/30"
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
                {shown.length === 0 &&
                  ['ENG-F2-Z1', 'ENG-F2-Z2', 'ENG-F2-Z3', 'SCI-F2-Z1', 'LIB-F1-Z1', 'SCI-F1-Z2'].map(
                    (code) => (
                      <Link
                        key={code}
                        to={`/r/${code}`}
                        className="rounded-xl border border-line bg-ink p-3 hover:border-sos/60"
                      >
                        <span className="text-[10px] font-bold text-muted">{code}</span>
                        <p className="mt-2 text-xs font-semibold">{t('needHelp')}</p>
                      </Link>
                    )
                  )}
              </div>

              <div className="mt-4 rounded-xl border border-sos/20 bg-sos-soft/30 p-3 text-[11px] leading-relaxed text-red-200/80">
                {t('demoZones')} · {t('privacyNote')}
              </div>
            </div>
          </div>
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
        <Link
          to="/volunteer"
          className="group rounded-2xl border border-line bg-panel p-6 transition hover:border-sos/50"
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">For responders</p>
          <h3 className="mt-2 text-xl font-black">{t('openVolunteer')}</h3>
          <p className="mt-2 text-sm text-muted">Availability, live alerts, kit route and 20s countdown.</p>
          <span className="mt-4 inline-block text-sm font-bold text-sos group-hover:translate-x-1">→</span>
        </Link>
        <Link
          to="/admin"
          className="group rounded-2xl border border-line bg-panel p-6 transition hover:border-sos/50"
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">For campus security</p>
          <h3 className="mt-2 text-xl font-black">{t('openAdmin')}</h3>
          <p className="mt-2 text-sm text-muted">Live map, incident response, kit inventory, QR posters and analytics.</p>
          <span className="mt-4 inline-block text-sm font-bold text-sos group-hover:translate-x-1">→</span>
        </Link>
        <Link
          to={auth ? '/admin/qr' : '/admin/login'}
          className="group rounded-2xl border border-line bg-panel p-6 transition hover:border-sos/50"
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">For every floor</p>
          <h3 className="mt-2 text-xl font-black">{t('qrPosters')}</h3>
          <p className="mt-2 text-sm text-muted">Generate and print a unique QR poster for every zone.</p>
          <span className="mt-4 inline-block text-sm font-bold text-sos group-hover:translate-x-1">→</span>
        </Link>
      </section>
    </div>
  );
}
