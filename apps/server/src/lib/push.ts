import fs from 'fs';
import path from 'path';
import webpush from 'web-push';
import { env } from '../env';
import { prisma } from '../db';

let publicKey = env.vapidPublicKey;
let privateKey = env.vapidPrivateKey;
let initialized = false;

interface StoredKeys {
  publicKey: string;
  privateKey: string;
}

function readStoredKeys(): StoredKeys | null {
  try {
    if (!fs.existsSync(env.vapidKeyFile)) return null;
    const parsed = JSON.parse(fs.readFileSync(env.vapidKeyFile, 'utf8'));
    if (parsed?.publicKey && parsed?.privateKey) return parsed;
  } catch (err) {
    console.warn('[push] Could not read VAPID key file', err);
  }
  return null;
}

function persistKeys(keys: StoredKeys) {
  try {
    fs.mkdirSync(path.dirname(env.vapidKeyFile), { recursive: true });
    fs.writeFileSync(env.vapidKeyFile, JSON.stringify(keys, null, 2), { mode: 0o600 });
    console.warn(`[push] Generated and saved stable VAPID keys at ${env.vapidKeyFile}`);
  } catch (err) {
    console.warn('[push] Could not persist VAPID keys; push will reset on restart', err);
  }
}

function ensureKeys() {
  if (initialized) return;

  if (!publicKey || !privateKey) {
    const stored = readStoredKeys();
    if (stored) {
      publicKey = stored.publicKey;
      privateKey = stored.privateKey;
    } else {
      const keys = webpush.generateVAPIDKeys();
      publicKey = keys.publicKey;
      privateKey = keys.privateKey;
      persistKeys(keys);
    }
  }

  webpush.setVapidDetails(env.vapidSubject, publicKey, privateKey);
  initialized = true;
}

export function getVapidPublicKey(): string {
  ensureKeys();
  return publicKey;
}

export async function sendPushToUser(
  userId: string,
  payload: { title: string; body: string; url: string; tag?: string }
) {
  try {
    ensureKeys();
    const subs = await prisma.pushSubscription.findMany({ where: { userId } });
    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            JSON.stringify(payload)
          );
        } catch (err: any) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
          }
        }
      })
    );
  } catch (err) {
    console.error('[push] failed', err);
  }
}
