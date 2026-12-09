export const INCIDENT_TYPES = ['MEDICAL', 'FIRE', 'ACCIDENT', 'HARASSMENT'] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];

export const INCIDENT_STATUSES = [
  'OPEN',
  'ALERTING',
  'ACCEPTED',
  'ESCALATED',
  'RESOLVED',
  'CANCELLED',
] as const;

export const ASSIGNMENT_STATUSES = [
  'ALERTED',
  'ACCEPTED',
  'DECLINED',
  'TIMEOUT',
  'CANCELLED',
] as const;

export const ROLES = ['VOLUNTEER', 'SECURITY', 'ADMIN'] as const;
export const TRAININGS = ['BASIC', 'FIRST_AID', 'CPR'] as const;

export const BASELINE_RESPONSE_SECONDS = 540;
export const MAX_NOTE_LENGTH = 280;
export const LOCATION_STALE_MS = 10 * 60 * 1000;
export const DEDUPE_WINDOW_MS = 2 * 60 * 1000;
export const REPORTER_RATE_WINDOW_MS = 10 * 60 * 1000;
export const REPORTER_RATE_MAX = 3;
export const FALSE_ALARM_CANCEL_WINDOW_MS = 15 * 1000;
export const FALSE_ALARM_BLOCK_THRESHOLD = 3;
export const FALSE_ALARM_BLOCK_MS = 24 * 60 * 60 * 1000;

export const TRAINING_BONUS: Record<string, number> = {
  BASIC: 0,
  FIRST_AID: 20,
  CPR: 40,
};

export const PUBLIC_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
