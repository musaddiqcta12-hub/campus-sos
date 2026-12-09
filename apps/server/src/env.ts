import 'dotenv/config';
import path from 'path';

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return value === 'true' || value === '1';
}

function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: num(process.env.PORT, 4000),
  databaseUrl: process.env.DATABASE_URL || 'file:./dev.db',
  jwtSecret: process.env.JWT_SECRET || 'campus-sos-dev-secret',
  webOrigin: process.env.WEB_ORIGIN || 'http://localhost:5173',
  publicWebUrl: process.env.PUBLIC_WEB_URL || 'http://localhost:5173',
  ipSalt: process.env.IP_HASH_SALT || 'campus-sos-ip-salt',
  demoMode: bool(process.env.DEMO_MODE, true),
  waveSize: num(process.env.WAVE_SIZE, 3),
  waveTimeoutMs: num(process.env.WAVE_TIMEOUT_MS, 20000),
  maxWaves: num(process.env.MAX_WAVES, 2),
  securityPhone: process.env.SECURITY_PHONE || '+919000000001',
  ambulancePhone: process.env.AMBULANCE_PHONE || '+919000000002',
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY || '',
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || '',
  vapidSubject: process.env.VAPID_SUBJECT || 'mailto:security@campus.edu',
  vapidKeyFile: process.env.VAPID_KEY_FILE || path.resolve(__dirname, '../data/vapid.json'),
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || '',
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || '',
  twilioFrom: process.env.TWILIO_FROM || '',
  serveWeb: bool(process.env.SERVE_WEB, false),
  webDist: process.env.WEB_DIST || path.resolve(__dirname, '../../web/dist'),
};

export function assertProductionConfig() {
  if (env.nodeEnv !== 'production') return;

  if (!env.jwtSecret || env.jwtSecret === 'campus-sos-dev-secret' || env.jwtSecret.length < 32) {
    throw new Error(
      'Refusing to start in production with a weak/default JWT_SECRET. Set a 32+ character secret.'
    );
  }

  if (/localhost|127\.0\.0\.1/.test(env.webOrigin) || /localhost|127\.0\.0\.1/.test(env.publicWebUrl)) {
    console.warn('[config] WEB_ORIGIN/PUBLIC_WEB_URL still point at localhost. QR posters will not work on phones.');
  }
  if (env.demoMode) {
    console.warn('[config] DEMO_MODE is enabled in production. Disable it for a real deployment.');
  }
  if (env.securityPhone === '+919000000001' || env.ambulancePhone === '+919000000002') {
    console.warn('[config] Placeholder security/ambulance phone numbers are still configured.');
  }
}
