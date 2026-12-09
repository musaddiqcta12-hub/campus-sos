import { LOCATION_STALE_MS, TRAINING_BONUS } from '../constants';
import { floorPenaltyMeters, etaSeconds, haversineMeters } from './geo';

export interface MatchTarget {
  lat: number;
  lng: number;
  floor: number;
}

export interface RankCandidate {
  id: string;
  name: string;
  training: string;
  lastLat: number | null;
  lastLng: number | null;
  lastFloor: number | null;
  lastLocationAt: Date | null;
  activeLoad: number;
}

export interface RankedCandidate {
  id: string;
  name: string;
  training: string;
  score: number;
  distanceMeters: number;
  etaSeconds: number;
  floorDelta: number;
  activeLoad: number;
}

export function scoreCandidate(
  candidate: RankCandidate,
  target: MatchTarget,
  now: Date = new Date()
): RankedCandidate | null {
  if (candidate.lastLat == null || candidate.lastLng == null) return null;
  if (!candidate.lastLocationAt) return null;
  if (now.getTime() - candidate.lastLocationAt.getTime() > LOCATION_STALE_MS) return null;

  const distance = haversineMeters(
    { lat: candidate.lastLat, lng: candidate.lastLng },
    { lat: target.lat, lng: target.lng }
  );
  const volunteerFloor = candidate.lastFloor ?? target.floor;
  const floorPenalty = floorPenaltyMeters(volunteerFloor, target.floor);

  const minutesStale = Math.max(
    0,
    Math.min(15, (now.getTime() - candidate.lastLocationAt.getTime()) / 60_000)
  );
  const staleness = minutesStale * 5;
  const load = Math.max(0, candidate.activeLoad) * 25;
  const bonus = TRAINING_BONUS[candidate.training] ?? 0;

  return {
    id: candidate.id,
    name: candidate.name,
    training: candidate.training,
    score: distance + floorPenalty + staleness + load - bonus,
    distanceMeters: Math.round(distance),
    etaSeconds: etaSeconds(distance + floorPenalty),
    floorDelta: Math.abs(volunteerFloor - target.floor),
    activeLoad: candidate.activeLoad,
  };
}

export function rankVolunteers(
  candidates: RankCandidate[],
  target: MatchTarget,
  options: { excludeIds?: string[]; limit?: number; now?: Date } = {}
): RankedCandidate[] {
  const exclude = new Set(options.excludeIds ?? []);
  const now = options.now ?? new Date();
  return candidates
    .filter((c) => !exclude.has(c.id))
    .map((c) => scoreCandidate(c, target, now))
    .filter((c): c is RankedCandidate => c !== null)
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      if (a.activeLoad !== b.activeLoad) return a.activeLoad - b.activeLoad;
      return a.id.localeCompare(b.id);
    })
    .slice(0, options.limit ?? 3);
}

export interface KitCandidate {
  id: string;
  code: string;
  label: string;
  lat: number;
  lng: number;
  floor: number;
  status: string;
}

export interface KitChoice {
  kit: KitCandidate;
  cost: number;
}

export function chooseBestKit(
  kits: KitCandidate[],
  volunteer: MatchTarget,
  victim: MatchTarget
): KitChoice | null {
  let best: KitChoice | null = null;

  for (const kit of kits) {
    if (kit.status === 'MISSING') continue;
    const volunteerToKit = haversineMeters(
      { lat: volunteer.lat, lng: volunteer.lng },
      { lat: kit.lat, lng: kit.lng }
    );
    const kitToVictim = haversineMeters(
      { lat: kit.lat, lng: kit.lng },
      { lat: victim.lat, lng: victim.lng }
    );
    const cost =
      0.6 * volunteerToKit +
      kitToVictim +
      90 * Math.abs(volunteer.floor - kit.floor) +
      60 * Math.abs(kit.floor - victim.floor);

    if (!best || cost < best.cost) best = { kit, cost };
  }

  return best;
}
