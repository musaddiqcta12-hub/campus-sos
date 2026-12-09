export interface RecentIncident {
  publicId: string;
  token: string;
  type: string;
  zone: string;
  building: string;
  createdAt: string;
  savedAt: string;
}

const STORAGE_KEY = 'campus-sos-recent-incidents';
const MAX_ITEMS = 5;

export function getRecentIncidents(): RecentIncident[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentIncident =>
        typeof item?.publicId === 'string' && typeof item?.token === 'string'
    );
  } catch {
    return [];
  }
}

export function findRecentIncident(publicId: string): RecentIncident | null {
  return getRecentIncidents().find((item) => item.publicId === publicId) ?? null;
}

export function addRecentIncident(entry: Omit<RecentIncident, 'savedAt'>) {
  const existing = getRecentIncidents().filter((item) => item.publicId !== entry.publicId);
  const next = [{ ...entry, savedAt: new Date().toISOString() }, ...existing].slice(0, MAX_ITEMS);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export function removeRecentIncident(publicId: string) {
  const next = getRecentIncidents().filter((item) => item.publicId !== publicId);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export function clearRecentIncidents() {
  localStorage.removeItem(STORAGE_KEY);
}
