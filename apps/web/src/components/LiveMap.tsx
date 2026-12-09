import { useEffect } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, Polyline, TileLayer, useMap } from 'react-leaflet';

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  label: string;
  color?: 'red' | 'green' | 'blue' | 'amber';
  sublabel?: string;
}

const COLORS: Record<string, string> = {
  red: '#e11d2e',
  green: '#22c55e',
  blue: '#3b82f6',
  amber: '#f59e0b',
};

function pinIcon(color: string, label: string) {
  const bg = COLORS[color] ?? COLORS.red;
  return L.divIcon({
    className: 'campus-pin',
    html: `<div style="
      width:26px;height:26px;border-radius:999px;background:${bg};
      border:3px solid rgba(255,255,255,.92);
      box-shadow:0 0 0 6px ${bg}22, 0 6px 16px rgba(0,0,0,.55);
      display:grid;place-items:center;color:white;font:700 10px/1 ui-sans-serif,system-ui;
    ">${label}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function Recenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
      map.setView(center, map.getZoom(), { animate: false });
    }, 120);
    return () => clearTimeout(timer);
  }, [center[0], center[1], map]);
  return null;
}

export function LiveMap({
  markers,
  center,
  path,
  height = 320,
  zoom = 16,
}: {
  markers: MapMarker[];
  center?: [number, number];
  path?: [number, number][];
  height?: number;
  zoom?: number;
}) {
  const resolvedCenter: [number, number] =
    center ??
    (markers.length > 0
      ? [markers[0].lat, markers[0].lng]
      : [12.9721, 77.5949]);

  return (
    <div style={{ height }} className="overflow-hidden rounded-xl border border-line">
      <MapContainer
        center={resolvedCenter}
        zoom={zoom}
        scrollWheelZoom={false}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors'
          url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
          maxNativeZoom={16}
          maxZoom={19}
        />
        <Recenter center={resolvedCenter} />
        {path && path.length > 1 && <Polyline positions={path} color="#e11d2e" weight={3} dashArray="6 6" />}
        {markers.map((marker) => (
          <Marker
            key={marker.id}
            position={[marker.lat, marker.lng]}
            icon={pinIcon(marker.color ?? 'red', marker.label.slice(0, 1).toUpperCase())}
          >
            <Popup>
              <div className="text-xs">
                <strong>{marker.label}</strong>
                {marker.sublabel && <div>{marker.sublabel}</div>}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
