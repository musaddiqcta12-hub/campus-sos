import type {
  AdminIncident,
  AdminOverview,
  AdminVolunteer,
  AssignmentDetail,
  AssignmentRoute,
  ActiveAssignment,
  PublicIncident,
  User,
  VolunteerAlert,
  VolunteerHistory,
  Zone,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || '';
const AUTH_KEY = 'campus-sos-auth';
const CLIENT_KEY = 'campus-sos-client';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface AuthState {
  token: string;
  user: User;
}

export function getAuth(): AuthState | null {
  try {
    // sessionStorage keeps the admin console and volunteer tabs independent,
    // which is essential for the multi-tab live demo.
    const raw = sessionStorage.getItem(AUTH_KEY);
    return raw ? (JSON.parse(raw) as AuthState) : null;
  } catch {
    return null;
  }
}

export function setAuth(auth: AuthState) {
  sessionStorage.setItem(AUTH_KEY, JSON.stringify(auth));
}

export function clearAuth() {
  sessionStorage.removeItem(AUTH_KEY);
}

export function getClientId(): string {
  let id = localStorage.getItem(CLIENT_KEY);
  if (!id) {
    id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `client-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(CLIENT_KEY, id);
  }
  return id;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  headers?: Record<string, string>;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const token =
    options.token === null ? null : options.token ?? getAuth()?.token ?? null;
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const contentType = response.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const err = (data as any)?.error;
    throw new ApiError(
      response.status,
      err?.code ?? 'REQUEST_FAILED',
      err?.message ?? `Request failed (${response.status})`
    );
  }

  return data as T;
}

export const api = {
  get: <T>(path: string, options: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    request<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    request<T>(path, { ...options, method: 'POST', body }),
  patch: <T>(path: string, body?: unknown, options: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    request<T>(path, { ...options, method: 'PATCH', body }),
  del: <T>(path: string, body?: unknown, options: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    request<T>(path, { ...options, method: 'DELETE', body }),
};

export const authApi = {
  async login(email: string, password: string) {
    const result = await request<AuthState>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
      token: null,
    });
    setAuth(result);
    return result;
  },
  async me() {
    return request<{ user: User }>('/api/auth/me');
  },
  logout() {
    clearAuth();
  },
};

export const reporterApi = {
  create(body: {
    zoneCode: string;
    type: string;
    note?: string;
    lang?: string;
    clientId: string;
  }) {
    return request<{
      publicId: string;
      accessToken: string;
      deduped: boolean;
      incident: PublicIncident;
    }>('/api/incidents', { method: 'POST', body, token: null });
  },
  get(publicId: string, token: string) {
    return request<PublicIncident>(`/api/incidents/${publicId}`, {
      token: null,
      headers: { 'x-incident-token': token },
    });
  },
  cancel(publicId: string, token: string) {
    return request<{ ok: boolean; incident: PublicIncident }>(
      `/api/incidents/${publicId}/cancel`,
      { method: 'POST', token: null, headers: { 'x-incident-token': token } }
    );
  },
};

export const zoneApi = {
  list() {
    return request<Zone[]>('/api/zones', { token: null });
  },
  get(code: string) {
    return request<Zone>(`/api/zones/${code}`, { token: null });
  },
};

export const volunteerApi = {
  me() {
    return request<{ user: User; assignments: ActiveAssignment[] }>('/api/volunteer/me');
  },
  history() {
    return request<VolunteerHistory>('/api/volunteer/history');
  },
  setStatus(body: {
    isAvailable?: boolean;
    lat?: number;
    lng?: number;
    floor?: number;
    zoneCode?: string;
  }) {
    return request<{ user: User }>('/api/volunteer/status', { method: 'PATCH', body });
  },
  assignment(id: string) {
    return request<AssignmentDetail>(`/api/assignments/${id}`);
  },
  accept(id: string) {
    return request<{
      assignment: { id: string; status: string };
      incident: PublicIncident;
      route: AssignmentRoute;
    }>(`/api/assignments/${id}/accept`, { method: 'POST' });
  },
  decline(id: string) {
    return request<{ ok: boolean; escalated: boolean }>(`/api/assignments/${id}/decline`, {
      method: 'POST',
    });
  },
  route(id: string) {
    return request<AssignmentRoute>(`/api/assignments/${id}/route`);
  },
  resolve(id: string) {
    return request<{ ok: boolean; incident: PublicIncident }>(`/api/assignments/${id}/resolve`, {
      method: 'POST',
    });
  },
};

export const adminApi = {
  overview() {
    return request<AdminOverview>('/api/admin/overview');
  },
  incidents(status = 'active') {
    return request<AdminIncident[]>(`/api/admin/incidents?status=${status}`);
  },
  resolve(id: string, outcome: 'RESOLVED' | 'FALSE_ALARM') {
    return request<{ ok: boolean }>(`/api/admin/incidents/${id}/resolve`, {
      method: 'POST',
      body: { outcome },
    });
  },
  escalate(id: string) {
    return request<{ ok: boolean }>(`/api/admin/incidents/${id}/escalate`, { method: 'POST' });
  },
  volunteers() {
    return request<AdminVolunteer[]>('/api/admin/volunteers');
  },
  updateVolunteer(id: string, body: { isAvailable?: boolean; training?: string }) {
    return request<AdminVolunteer>(`/api/admin/volunteers/${id}`, { method: 'PATCH', body });
  },
  kits() {
    return request<any[]>('/api/admin/kits');
  },
  sms() {
    return request<any[]>('/api/admin/sms');
  },
  abuse() {
    return request<any[]>('/api/admin/abuse');
  },
  unblockAbuse(ipHash: string) {
    return request<{ ok: boolean }>(`/api/admin/abuse/${encodeURIComponent(ipHash)}/unblock`, {
      method: 'POST',
    });
  },
  updateKit(id: string, body: { status?: string }) {
    return request<any>(`/api/admin/kits/${id}`, { method: 'PATCH', body });
  },
  qr(buildingId: string, floor: number) {
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    return request<{
      building: { id: string; name: string; code: string; floors: number };
      floor: number;
      baseUrl: string;
      zones: {
        id: string;
        code: string;
        name: string;
        floor: number;
        mapX: number;
        mapY: number;
        url: string;
      }[];
    }>(
      `/api/admin/qr?buildingId=${encodeURIComponent(buildingId)}&floor=${floor}&baseUrl=${encodeURIComponent(baseUrl)}`
    );
  },
  async downloadQrPdf(buildingId: string, floor: number, filename: string) {
    const auth = getAuth();
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const response = await fetch(
      `${API_BASE}/api/admin/qr.pdf?buildingId=${encodeURIComponent(buildingId)}&floor=${floor}&baseUrl=${encodeURIComponent(baseUrl)}`,
      { headers: auth ? { Authorization: `Bearer ${auth.token}` } : {} }
    );
    if (!response.ok) throw new ApiError(response.status, 'PDF_FAILED', 'Could not generate PDF.');
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },
};

export const demoApi = {
  state() {
    return request<any>('/api/demo/state');
  },
  move() {
    return request<{ ok: boolean; moved: number }>('/api/demo/move', { method: 'POST' });
  },
  fire(body: { zoneCode?: string; type?: string; autoAcceptAfterMs?: number }) {
    return request<PublicIncident>('/api/demo/incident', { method: 'POST', body });
  },
  accept() {
    return request<any>('/api/demo/accept', { method: 'POST', body: {} });
  },
  reset() {
    return request<{ ok: boolean }>('/api/demo/reset', { method: 'POST' });
  },
};
