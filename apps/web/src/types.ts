export type Role = 'VOLUNTEER' | 'SECURITY' | 'ADMIN';
export type Training = 'BASIC' | 'FIRST_AID' | 'CPR';
export type IncidentType = 'MEDICAL' | 'FIRE' | 'ACCIDENT' | 'HARASSMENT';
export type IncidentStatus =
  | 'OPEN'
  | 'ALERTING'
  | 'ACCEPTED'
  | 'ESCALATED'
  | 'RESOLVED'
  | 'CANCELLED';

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: Role;
  languages: string;
  training: Training;
  isAvailable: boolean;
  lastLat?: number | null;
  lastLng?: number | null;
  lastFloor?: number | null;
  lastZoneId?: string | null;
  lastLocationAt?: string | null;
}

export interface Zone {
  id: string;
  code: string;
  name: string;
  floor: number;
  lat: number;
  lng: number;
  mapX: number;
  mapY: number;
  building: { id: string; code: string; name: string; floors?: number };
  nearestKit?: KitSummary | null;
}

export interface KitSummary {
  id?: string;
  code: string;
  label: string;
  floor: number;
  distanceMeters: number;
  contents?: string[];
}

export interface PublicIncident {
  publicId: string;
  type: IncidentType;
  status: IncidentStatus;
  note: string | null;
  createdAt: string;
  zone: { code: string; name: string; building: string; floor: number };
  wave: number;
  waveDeadlineAt: string | null;
  helpersAlerted: number;
  helpersAccepted: number;
  accepted: { name: string; training: Training; etaSeconds: number } | null;
  kit: { code: string; label: string; floor: number; distanceMeters: number } | null;
  escalatedAt: string | null;
  resolvedAt: string | null;
  responseSeconds: number | null;
  timeline: { at: string; label: string }[];
  serverTime: string;
}

export interface AdminIncident extends PublicIncident {
  id: string;
  buildingId: string;
  floor: number;
  lat: number;
  lng: number;
  reporterIpHash: string | null;
  assignments: {
    id: string;
    volunteerId: string;
    name: string;
    training: Training;
    wave: number;
    status: 'ALERTED' | 'ACCEPTED' | 'DECLINED' | 'TIMEOUT' | 'CANCELLED';
    distanceMeters: number;
    etaSeconds: number;
    alertedAt: string;
    respondedAt: string | null;
    lat: number | null;
    lng: number | null;
    floor: number | null;
  }[];
}

export interface VolunteerAlert {
  assignmentId: string;
  wave: number;
  expiresAt: string;
  incident: {
    publicId: string;
    type: IncidentType;
    note: string | null;
    zone: { code: string; name: string; building: string; floor: number };
    distanceMeters: number;
    etaSeconds: number;
  };
}

export interface AssignmentRoute {
  assignmentId: string;
  kit: {
    code: string;
    label: string;
    floor: number;
    lat: number;
    lng: number;
    mapX: number;
    mapY: number;
    distanceMeters: number;
  } | null;
  victim: {
    lat: number;
    lng: number;
    zone: { code: string; name: string; building: string; floor: number };
    distanceMeters: number;
  };
  totalDistanceMeters: number;
  totalEtaSeconds: number;
  steps: string[];
}

export interface AssignmentDetail {
  assignment: {
    id: string;
    status: 'ALERTED' | 'ACCEPTED' | 'DECLINED' | 'TIMEOUT' | 'CANCELLED';
    wave: number;
    distanceMeters: number;
    etaSeconds: number;
    respondedAt: string | null;
  };
  alert: VolunteerAlert;
  incident: PublicIncident;
  route: AssignmentRoute | null;
}

export interface ActiveAssignment extends VolunteerAlert {
  status: 'ALERTED' | 'ACCEPTED';
}

export interface VolunteerHistoryItem {
  assignmentId: string;
  status: 'ACCEPTED' | 'DECLINED' | 'TIMEOUT' | 'CANCELLED';
  wave: number;
  distanceMeters: number;
  etaSeconds: number;
  alertedAt: string;
  respondedAt: string | null;
  incident: {
    publicId: string;
    type: IncidentType;
    status: IncidentStatus;
    createdAt: string;
    acceptedAt: string | null;
    resolvedAt: string | null;
    responseSeconds: number | null;
    zone: { code: string; name: string; building: string; floor: number };
  };
}

export interface VolunteerHistory {
  stats: {
    totalAssignments: number;
    accepted: number;
    resolved: number;
    avgResponseSeconds: number;
  };
  items: VolunteerHistoryItem[];
}

export interface Analytics {
  windowDays: number;
  totalIncidents: number;
  avgResponseSeconds: number;
  p50ResponseSeconds: number;
  p90ResponseSeconds: number;
  baselineSeconds: number;
  improvementPct: number;
  acceptanceRate: number;
  byType: { type: string; count: number }[];
  daily: { date: string; count: number; avgResponseSeconds: number }[];
  volunteers: { total: number; available: number };
  kits: { total: number; ok: number; low: number; missing: number };
  activeIncidents: number;
}

export interface AdminOverview {
  activeIncidents: AdminIncident[];
  volunteers: { total: number; available: number };
  kits: { total: number; ok: number; low: number; missing: number };
  analytics: Analytics;
  serverTime: string;
}

export interface AdminVolunteer extends User {
  activeAssignments: number;
}
