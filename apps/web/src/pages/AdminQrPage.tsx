import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import { useI18n } from '../lib/i18n';
import { adminApi, zoneApi } from '../lib/api';
import type { Zone } from '../types';

interface BuildingOption {
  id: string;
  name: string;
  code: string;
  floors: number;
}

interface QrZone {
  id: string;
  code: string;
  name: string;
  floor: number;
  url: string;
}

export function AdminQrPage() {
  const { t } = useI18n();
  const [zones, setZones] = useState<Zone[]>([]);
  const [buildingId, setBuildingId] = useState('');
  const [floor, setFloor] = useState(2);
  const [qrZones, setQrZones] = useState<QrZone[]>([]);
  const [images, setImages] = useState<Record<string, string>>({});
  const [buildingName, setBuildingName] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const buildings = useMemo<BuildingOption[]>(() => {
    const map = new Map<string, BuildingOption>();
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

  useEffect(() => {
    zoneApi
      .list()
      .then((list) => {
        setZones(list);
        const first = list[0];
        if (first) {
          setBuildingId(first.building.id);
          setFloor(first.building.floors && first.building.floors >= 2 ? 2 : 1);
        }
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!buildingId) return;
    setBusy(true);
    adminApi
      .qr(buildingId, floor)
      .then(async (result) => {
        setQrZones(result.zones);
        setBuildingName(result.building.name);
        setBaseUrl(result.baseUrl);
        const pairs = await Promise.all(
          result.zones.map(async (zone) => [
            zone.code,
            await QRCode.toDataURL(zone.url, {
              width: 480,
              margin: 1,
              color: { dark: '#0a0a0b', light: '#ffffff' },
            }),
          ] as const)
        );
        setImages(Object.fromEntries(pairs));
        setError('');
      })
      .catch((err) => setError(err.message))
      .finally(() => setBusy(false));
  }, [buildingId, floor]);

  const selectedBuilding = buildings.find((building) => building.id === buildingId);

  async function downloadPdf() {
    if (!selectedBuilding) return;
    setBusy(true);
    try {
      await adminApi.downloadQrPdf(
        selectedBuilding.id,
        floor,
        `campus-sos-${selectedBuilding.code}-floor-${floor}.pdf`
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="py-8 print:py-0">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-sos">Admin tool</p>
          <h1 className="mt-2 text-3xl font-black">{t('qrTitle')}</h1>
          <p className="mt-1 max-w-xl text-sm text-muted">{t('qrSub')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/admin"
            className="rounded-lg border border-line bg-raised px-3 py-2 text-xs font-semibold text-muted hover:text-cream"
          >
            ← Dashboard
          </Link>
          <button
            type="button"
            onClick={downloadPdf}
            disabled={busy}
            className="rounded-lg bg-sos px-3.5 py-2 text-xs font-bold text-white hover:bg-red-600 disabled:opacity-50"
          >
            {t('downloadPdf')}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg border border-line bg-raised px-3.5 py-2 text-xs font-bold text-cream hover:border-zinc-500"
          >
            {t('print')}
          </button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-panel p-4 print:hidden">
        <div>
          <label className="label" htmlFor="building">
            {t('building')}
          </label>
          <select
            id="building"
            value={buildingId}
            onChange={(event) => {
              const next = buildings.find((building) => building.id === event.target.value);
              setBuildingId(event.target.value);
              if (next) setFloor(next.floors >= 2 ? 2 : 1);
            }}
            className="input min-w-[220px] py-2 text-sm"
          >
            {buildings.map((building) => (
              <option key={building.id} value={building.id}>
                {building.name} ({building.code})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="floor">
            {t('selectFloor')}
          </label>
          <select
            id="floor"
            value={floor}
            onChange={(event) => setFloor(Number(event.target.value))}
            className="input min-w-[140px] py-2 text-sm"
          >
            {Array.from({ length: selectedBuilding?.floors ?? 3 }, (_, index) => index + 1).map(
              (value) => (
                <option key={value} value={value}>
                  Floor {value}
                </option>
              )
            )}
          </select>
        </div>
        <div className="ml-auto text-right text-[11px] text-muted">
          <p className="font-bold text-cream">{qrZones.length} posters</p>
          <p>{t('posterHint')}</p>
          <p className="mt-1 font-mono text-[10px] text-zinc-500">QR base: {baseUrl}</p>
          {/localhost|127\.0\.0\.1/.test(baseUrl) && (
            <p className="mt-1 max-w-xs text-[10px] text-amber-300">
              Phone scanning will fail while this is localhost. Open the admin console on your LAN IP or HTTPS and regenerate.
            </p>
          )}
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-sos/40 bg-sos/10 px-4 py-3 text-sm text-red-200 print:hidden">
          {error}
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2">
        {qrZones.map((zone) => (
          <article
            key={zone.id}
            className="overflow-hidden rounded-2xl border border-zinc-300 bg-white text-zinc-900 shadow-card print:break-inside-avoid print:shadow-none"
          >
            <div className="flex items-center justify-between bg-[#0a0a0b] px-4 py-3">
              <span className="text-sm font-black text-white">
                Campus<span className="text-sos">SOS</span>
              </span>
              <span className="text-[8px] font-bold uppercase tracking-[0.18em] text-red-300">
                90-second response
              </span>
            </div>
            <div className="p-5">
              <div className="mx-auto w-full max-w-[220px] bg-white p-2">
                {images[zone.code] ? (
                  <img src={images[zone.code]} alt={`QR code for ${zone.code}`} className="w-full" />
                ) : (
                  <div className="aspect-square animate-pulse rounded bg-zinc-100" />
                )}
              </div>
              <div className="mt-3 text-center">
                <p className="text-[11px] font-bold leading-tight">{buildingName}</p>
                <p className="text-[10px] text-zinc-500">{zone.name.replace(/·/g, '-')}</p>
                <p className="mt-1 font-mono text-[10px] font-bold text-red-700">{zone.code}</p>
                <p className="mt-2 text-[10px] font-black uppercase tracking-wider">
                  {t('scanMe')}
                </p>
                <p className="mt-1 text-[8px] text-zinc-500">
                  No app. No login. Alerts 3 nearby trained volunteers.
                </p>
              </div>
            </div>
          </article>
        ))}
      </div>

      {qrZones.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed border-line bg-panel p-10 text-center text-sm text-muted">
          No zones on this floor.
        </div>
      )}
    </div>
  );
}
