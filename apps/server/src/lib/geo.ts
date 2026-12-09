export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_M = 6371_000;

export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export function floorPenaltyMeters(fromFloor: number, toFloor: number): number {
  const delta = Math.abs(fromFloor - toFloor);
  if (delta === 0) return 0;
  if (delta === 1) return 60;
  if (delta === 2) return 120;
  return 120 + (delta - 2) * 40;
}

export function etaSeconds(distanceMeters: number): number {
  return Math.round(distanceMeters / 1.6) + 8;
}

export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}
