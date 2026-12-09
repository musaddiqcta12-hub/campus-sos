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
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || '',
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || '',
  twilioFrom: process.env.TWILIO_FROM || '',
  serveWeb: bool(process.env.SERVE_WEB, false),
  webDist: process.env.WEB_DIST || path.resolve(__dirname, '../../web/dist'),
};
