import webpush from 'web-push';
import { env } from '../env';
import { prisma } from '../db';

let publicKey = env.vapidPublicKey;
let privateKey = env.vapidPrivateKey;
let initialized = false;

function ensureKeys() {
  if (initialized) return;
  if (!publicKey || !privateKey) {
    const keys = webpush.generateVAPIDKeys();
    publicKey = keys.publicKey;
    privateKey = keys.privateKey;
    console.warn(
      '[push] No VAPID keys in .env — generated ephemeral keys for this session. ' +
        'Subscriptions reset when the server restarts. Set VAPID keys for production.'
    );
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
