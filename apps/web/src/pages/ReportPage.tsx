import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { getClientId, reporterApi, zoneApi } from '../lib/api';
import { addRecentIncident } from '../lib/recent';
import type { IncidentType, Zone } from '../types';

const TYPES: { value: IncidentType; icon: string; color: string }[] = [
  { value: 'MEDICAL', icon: '✚', color: 'hover:border-red-500/70 hover:bg-red-500/10' },
  { value: 'FIRE', icon: '🔥', color: 'hover:border-orange-500/70 hover:bg-orange-500/10' },
  { value: 'ACCIDENT', icon: '⚠', color: 'hover:border-amber-500/70 hover:bg-amber-500/10' },
  { value: 'HARASSMENT', icon: '⬤', color: 'hover:border-purple-500/70 hover:bg-purple-500/10' },
];

export function ReportPage() {
  const { zoneCode = '' } = useParams();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [zone, setZone] = useState<Zone | null>(null);
  const [loadingZone, setLoadingZone] = useState(true);
  const [zoneError, setZoneError] = useState('');
  const [type, setType] = useState<IncidentType>('MEDICAL');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoadingZone(true);
    zoneApi
      .get(zoneCode)
      .then((z) => {
        setZone(z);
        setZoneError('');
      })
      .catch((err) => setZoneError(err.message))
      .finally(() => setLoadingZone(false));
  }, [zoneCode]);

  async function submit() {
    if (!zone) return;
    setSending(true);
    setError('');
    try {
      const result = await reporterApi.create({
        zoneCode: zone.code,
        type,
        note: note.trim() || undefined,
        lang,
        clientId: getClientId(),
      });
      sessionStorage.setItem(`sos-token-${result.publicId}`, result.accessToken);
      addRecentIncident({
        publicId: result.publicId,
        token: result.accessToken,
        type,
        zone: zone.name,
        building: zone.building.name,
        createdAt: result.incident.createdAt,
      });
      navigate(`/s/${result.publicId}?t=${encodeURIComponent(result.accessToken)}`);
    } catch (err: any) {
      setError(err.message ?? t('error'));
    } finally {
      setSending(false);
    }
  }

  if (loadingZone) {
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-line border-t-sos" />
      </div>
    );
  }

  if (zoneError || !zone) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-sos/15 text-2xl text-sos">
          !
        </div>
        <h1 className="mt-5 text-2xl font-black">{t('zoneNotFound')}</h1>
        <p className="mt-2 text-sm text-muted">{t('zoneNotFoundBody')}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/" className="rounded-xl border border-line bg-raised px-4 py-3 text-sm font-bold">
            {t('backHome')}
          </Link>
          <a
            href="tel:+919000000001"
            className="rounded-xl bg-sos px-4 py-3 text-sm font-bold text-white"
          >
            {t('callSecurity')}
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl py-8 sm:py-12">
      <Link to="/" className="text-xs font-semibold text-muted hover:text-cream">
        ← {t('backHome')}
      </Link>

      <div className="mt-5 overflow-hidden rounded-3xl border border-sos/25 bg-panel shadow-glow">
        <div className="border-b border-line bg-gradient-to-br from-sos/15 to-transparent p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-red-300">
                {zone.building.name} · Floor {zone.floor}
              </p>
              <h1 className="mt-2 text-3xl font-black leading-tight">{t('reportTitle')}</h1>
              <p className="mt-1 text-sm text-muted">{zone.name}</p>
            </div>
            <span className="shrink-0 rounded-xl border border-line bg-ink px-3 py-2 font-mono text-xs font-bold text-red-300">
              {zone.code}
            </span>
          </div>
          <p className="mt-4 text-xs text-muted">{t('reportSub')}</p>
        </div>

        <div className="p-5 sm:p-6">
          <label className="label">{t('emergencyType')}</label>
          <div className="grid grid-cols-2 gap-3">
            {TYPES.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setType(option.value)}
                className={`flex min-h-[92px] flex-col items-start justify-between rounded-2xl border p-4 text-left transition ${
                  type === option.value
                    ? 'border-sos bg-sos/15 shadow-glow'
                    : `border-line bg-ink ${option.color}`
                }`}
              >
                <span className="text-xl">{option.icon}</span>
                <span className="text-sm font-black tracking-wide">{t(option.value.toLowerCase())}</span>
              </button>
            ))}
          </div>

          <label className="label mt-6" htmlFor="note">
            {t('noteLabel')}
          </label>
          <textarea
            id="note"
            value={note}
            maxLength={280}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t('notePlaceholder')}
            rows={3}
            className="input resize-none"
          />
          <div className="mt-1 text-right text-[10px] text-zinc-500">{note.length}/280</div>

          {error && (
            <div className="mt-4 rounded-xl border border-sos/40 bg-sos/10 px-4 py-3 text-sm text-red-200">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={submit}
            disabled={sending}
            className="mt-5 flex w-full items-center justify-between rounded-2xl bg-sos px-6 py-5 text-left text-lg font-black text-white shadow-glow transition hover:bg-red-600 disabled:opacity-60"
          >
            <span>{sending ? t('sending') : t('sendAlert')}</span>
            <span className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-xl">→</span>
          </button>

          <div className="mt-5 rounded-xl border border-line bg-ink/80 p-4">
            <p className="text-[11px] leading-relaxed text-muted">🔒 {t('privacyNote')}</p>
            <p className="mt-2 text-[10px] leading-relaxed text-amber-200/80">
              CampusSOS is a campus response tool, not a replacement for emergency services. For
              immediate danger, call 112.
            </p>
            {zone.nearestKit && (
              <p className="mt-2 text-[11px] text-emerald-300/90">
                {t('nearestKit')}: {zone.nearestKit.label} · {zone.nearestKit.distanceMeters} m
              </p>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href="tel:+919000000001"
              className="flex-1 rounded-xl border border-line bg-raised px-4 py-3 text-center text-xs font-bold text-cream hover:border-zinc-500"
            >
              📞 {t('callSecurity')}
            </a>
            <a
              href="tel:112"
              className="flex-1 rounded-xl border border-line bg-raised px-4 py-3 text-center text-xs font-bold text-cream hover:border-zinc-500"
            >
              🚑 {t('callAmbulance')}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
