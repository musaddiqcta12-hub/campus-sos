import { describe, expect, it } from 'vitest';
import { chooseBestKit, rankVolunteers, RankCandidate } from '../src/lib/matching';

const now = new Date('2026-12-09T10:00:00.000Z');

function candidate(overrides: Partial<RankCandidate>): RankCandidate {
  return {
    id: 'v1',
    name: 'Test Volunteer',
    training: 'BASIC',
    lastLat: 12.9721,
    lastLng: 77.5949,
    lastFloor: 2,
    lastLocationAt: now,
    activeLoad: 0,
    ...overrides,
  };
}

describe('rankVolunteers', () => {
  it('puts the closest same-floor volunteer first', () => {
    const target = { lat: 12.9722, lng: 77.595, floor: 2 };
    const ranked = rankVolunteers(
      [
        candidate({ id: 'far', lastLat: 12.98, lastLng: 77.6 }),
        candidate({ id: 'near', lastLat: 12.97221, lastLng: 77.59501 }),
      ],
      target,
      { now }
    );
    expect(ranked[0].id).toBe('near');
    expect(ranked[0].distanceMeters).toBeLessThan(20);
  });

  it('applies a floor penalty and prefers same-floor helpers', () => {
    const target = { lat: 12.9722, lng: 77.595, floor: 2 };
    const ranked = rankVolunteers(
      [
        candidate({ id: 'other-floor', lastFloor: 1, lastLat: 12.97221, lastLng: 77.59501 }),
        candidate({ id: 'same-floor', lastFloor: 2, lastLat: 12.97221, lastLng: 77.59501 }),
      ],
      target,
      { now }
    );
    expect(ranked[0].id).toBe('same-floor');
    expect(ranked[1].floorDelta).toBe(1);
  });

  it('excludes already-alerted volunteers and stale locations', () => {
    const target = { lat: 12.9722, lng: 77.595, floor: 2 };
    const ranked = rankVolunteers(
      [
        candidate({ id: 'excluded' }),
        candidate({
          id: 'stale',
          lastLocationAt: new Date(now.getTime() - 11 * 60 * 1000),
        }),
        candidate({ id: 'ok' }),
      ],
      target,
      { excludeIds: ['excluded'], now }
    );
    expect(ranked.map((r) => r.id)).toEqual(['ok']);
  });

  it('rewards CPR training when distances are equal', () => {
    const target = { lat: 12.9722, lng: 77.595, floor: 2 };
    const ranked = rankVolunteers(
      [candidate({ id: 'basic' }), candidate({ id: 'cpr', training: 'CPR' })],
      target,
      { now }
    );
    expect(ranked[0].id).toBe('cpr');
  });
});

describe('chooseBestKit', () => {
  it('skips missing kits and picks the lowest detour', () => {
    const volunteer = { lat: 12.972, lng: 77.595, floor: 2 };
    const victim = { lat: 12.9723, lng: 77.5953, floor: 2 };
    const choice = chooseBestKit(
      [
        { id: 'missing', code: 'K0', label: 'Missing', lat: 12.9721, lng: 77.5951, floor: 2, status: 'MISSING' },
        { id: 'far', code: 'K1', label: 'Far', lat: 12.98, lng: 77.61, floor: 1, status: 'OK' },
        { id: 'near', code: 'K2', label: 'Near', lat: 12.9721, lng: 77.5951, floor: 2, status: 'OK' },
      ],
      volunteer,
      victim
    );
    expect(choice?.kit.id).toBe('near');
  });
});
